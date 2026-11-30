package drones.messaging;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.function.BooleanSupplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.dto.pedidos.CheckoutRequestDTO;
import drones.dto.pedidos.CheckoutResponseDTO;
import drones.dto.pedidos.ItemPedidoRequestDTO;
import drones.exception.ValidationException;
import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.EstornoEstoqueMessage;
import drones.messaging.dto.TipoEmailNotificacao;
import drones.messaging.dto.WebhookPagamentoMessage;
import drones.model.drones.Drone;
import drones.model.pedido.Pagamento;
import drones.model.pedido.PagamentoPix;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPagamento;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.DroneRepository;
import drones.repository.PagamentoRepository;
import drones.repository.PedidoRepository;
import drones.repository.UsuarioRepository;
import drones.services.CheckoutService;
import drones.services.InMemoryAsaasGateway;
import drones.services.PagamentoOrquestracaoService;
import drones.services.PedidoExpiracaoScheduler;
import drones.services.PedidoService;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySink;
import io.smallrye.reactive.messaging.memory.InMemorySource;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class PagamentoAssincronoFlowTest {

    @Inject
    CheckoutService checkoutService;

    @Inject
    PedidoService pedidoService;

    @Inject
    PagamentoOrquestracaoService pagamentoOrquestracaoService;

    @Inject
    PedidoExpiracaoScheduler expiracaoScheduler;

    @Inject
    InMemoryAsaasGateway asaasGateway;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    PagamentoRepository pagamentoRepository;

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    ObjectMapper objectMapper;

    @BeforeEach
    void prepararAmbiente() {
        asaasGateway.limpar();
        connector.sink("pagamentos-processamento-out").clear();
        connector.sink("pagamentos-webhooks-out").clear();
        connector.sink("notificacoes-email-out").clear();
        connector.sink("estoque-estorno-out").clear();
    }

    @Test
    void deveCriarCobrancaPixAssincronaEAprovarViaWebhookComRefundNoCancelamento() throws Exception {
        Long droneId = 1L;
        int estoqueInicial = QuarkusTransaction.requiringNew()
                .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
        Long enderecoId = obterPrimeiroEnderecoCliente();

        Long pedidoId = null;
        try {
            CheckoutResponseDTO checkout = checkoutService.finalizar(
                    new CheckoutRequestDTO(enderecoId, List.of(new ItemPedidoRequestDTO(droneId, 1)), "PIX"),
                    "cliente");
            pedidoId = checkout.pedido().id();
            assertEquals("PROCESSANDO", checkout.statusPagamento());
            assertNotNull(checkout.expiraEm());

            InMemorySink<String> procSink = connector.sink("pagamentos-processamento-out");
            aguardar(() -> !procSink.received().isEmpty());

            String procPayload = procSink.received().get(0).getPayload();
            InMemorySource<String> procSource = connector.source("pagamentos-processamento-in");
            procSource.send(procPayload);

            final Long idFinal = pedidoId;
            aguardar(() -> QuarkusTransaction.requiringNew().call(() -> {
                Pagamento p = pagamentoRepository.findUltimoByPedidoId(idFinal);
                return p != null && p.getStatusPagamento() == StatusPagamento.PENDENTE;
            }));

            PagamentoPix pix = QuarkusTransaction.requiringNew()
                    .call(() -> (PagamentoPix) pagamentoRepository.findUltimoByPedidoId(idFinal));
            assertNotNull(pix.getAsaasPaymentId());
            assertNotNull(pix.getPixQrCodeBase64());
            assertNotNull(pix.getPixCopiaECola());
            assertNotNull(pix.getInvoiceUrl());

            connector.sink("notificacoes-email-out").clear();
            String webhookJson = objectMapper.writeValueAsString(new WebhookPagamentoMessage(
                    "evt_aprovado_" + pix.getAsaasPaymentId(),
                    "PAYMENT_RECEIVED",
                    pix.getAsaasPaymentId(),
                    "RECEIVED",
                    null));
            InMemorySource<String> webhookSource = connector.source("pagamentos-webhooks-in");
            webhookSource.send(webhookJson);

            aguardar(() -> QuarkusTransaction.requiringNew().call(() ->
                    pedidoRepository.findById(idFinal).getStatusPedido() == StatusPedido.PAGO));

            InMemorySink<String> emailSink = connector.sink("notificacoes-email-out");
            aguardar(() -> !emailSink.received().isEmpty());
            EmailNotificacaoMessage confirmacao = objectMapper.readValue(
                    emailSink.received().get(0).getPayload(), EmailNotificacaoMessage.class);
            assertEquals(TipoEmailNotificacao.PEDIDO_CONFIRMADO, confirmacao.tipo());

            // Cancelar pedido PAGO deve disparar estorno real no Asaas e estorno de estoque
            emailSink.clear();
            Pedido cancelado = pedidoService.cancelar(pedidoId, "cliente", false);
            assertEquals(StatusPedido.CANCELADO, cancelado.getStatusPedido());
            assertTrue(asaasGateway.getEstornos().contains(pix.getAsaasPaymentId()));

            Pagamento pagEstornado = QuarkusTransaction.requiringNew()
                    .call(() -> pagamentoRepository.findUltimoByPedidoId(idFinal));
            assertEquals(StatusPagamento.ESTORNADO, pagEstornado.getStatusPagamento());

            InMemorySink<String> estornoSink = connector.sink("estoque-estorno-out");
            aguardar(() -> !estornoSink.received().isEmpty());
            EstornoEstoqueMessage estornoMsg = objectMapper.readValue(
                    estornoSink.received().get(0).getPayload(), EstornoEstoqueMessage.class);
            assertEquals(pedidoId, estornoMsg.pedidoId());
        } finally {
            limparPedidoERestaurarEstoque(pedidoId, droneId, estoqueInicial);
        }
    }

    @Test
    void deveManterJanela24hEmRecusaPermitirRetentativa1NExpirarApos24hEBloquearCancelamentoEnviado()
            throws Exception {
        Long droneId = 1L;
        int estoqueInicial = QuarkusTransaction.requiringNew()
                .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
        Long enderecoId = obterPrimeiroEnderecoCliente();

        Long pedidoId = null;
        try {
            CheckoutResponseDTO checkout = checkoutService.finalizar(
                    new CheckoutRequestDTO(enderecoId, List.of(new ItemPedidoRequestDTO(droneId, 1)), "CARTAO"),
                    "cliente");
            pedidoId = checkout.pedido().id();

            InMemorySink<String> procSink = connector.sink("pagamentos-processamento-out");
            aguardar(() -> !procSink.received().isEmpty());
            connector.source("pagamentos-processamento-in").send(procSink.received().get(0).getPayload());

            final Long idFinal = pedidoId;
            aguardar(() -> QuarkusTransaction.requiringNew().call(() -> {
                Pagamento p = pagamentoRepository.findUltimoByPedidoId(idFinal);
                return p != null && p.getStatusPagamento() == StatusPagamento.PENDENTE;
            }));
            String firstAsaasId = QuarkusTransaction.requiringNew()
                    .call(() -> pagamentoRepository.findUltimoByPedidoId(idFinal).getAsaasPaymentId());

            // Simula recusa via webhook -> mantém pedido PENDENTE na janela de 24h + envia e-mail PAGAMENTO_RECUSADO
            connector.sink("notificacoes-email-out").clear();
            connector.source("pagamentos-webhooks-in").send(objectMapper.writeValueAsString(
                    new WebhookPagamentoMessage(
                            "evt_recusado_" + firstAsaasId,
                            "PAYMENT_REFUSED",
                            firstAsaasId,
                            "REFUSED",
                            "Cartão não autorizado")));

            aguardar(() -> QuarkusTransaction.requiringNew().call(() ->
                    pagamentoRepository.findUltimoByPedidoId(idFinal).getStatusPagamento() == StatusPagamento.RECUSADO));

            Pedido pedidoAposRecusa = QuarkusTransaction.requiringNew().call(() -> pedidoRepository.findById(idFinal));
            assertEquals(StatusPedido.PENDENTE, pedidoAposRecusa.getStatusPedido());
            assertTrue(pedidoAposRecusa.getExpiraEm().isAfter(LocalDateTime.now().plusHours(23)));

            InMemorySink<String> emailSink = connector.sink("notificacoes-email-out");
            aguardar(() -> !emailSink.received().isEmpty());
            assertEquals(TipoEmailNotificacao.PAGAMENTO_RECUSADO,
                    objectMapper.readValue(emailSink.received().get(0).getPayload(), EmailNotificacaoMessage.class)
                            .tipo());

            // Retentativa 1:N trocando para PIX
            procSink.clear();
            Pagamento segundaTentativa = pagamentoOrquestracaoService.retentarPagamento(
                    pedidoId, "PIX", "cliente", false);
            assertEquals("PIX", segundaTentativa.getMetodo());
            assertEquals(StatusPagamento.PROCESSANDO, segundaTentativa.getStatusPagamento());
            aguardar(() -> !procSink.received().isEmpty());
            connector.source("pagamentos-processamento-in").send(procSink.received().get(0).getPayload());

            aguardar(() -> QuarkusTransaction.requiringNew().call(() ->
                    pagamentoRepository.findUltimoByPedidoId(idFinal).getStatusPagamento() == StatusPagamento.PENDENTE));

            List<Pagamento> tentativas = QuarkusTransaction.requiringNew()
                    .call(() -> pagamentoRepository.findByPedidoIdOrderByIdDesc(idFinal));
            assertEquals(2, tentativas.size());
            String secondAsaasId = tentativas.get(0).getAsaasPaymentId();

            // Sincronização manual consulta status no gateway e liquida o pedido
            asaasGateway.definirStatusCobranca(secondAsaasId, "RECEIVED");
            Pedido sincronizado = pagamentoOrquestracaoService.sincronizarStatusComGateway(pedidoId, "cliente", false);
            assertEquals(StatusPedido.PAGO, sincronizado.getStatusPedido());

            // Avança para ENVIADO e valida bloqueio de cancelamento
            Pedido enviado = pedidoService.atualizarStatusLogistico(pedidoId, StatusPedido.ENVIADO, "BR999SKY");
            assertEquals(StatusPedido.ENVIADO, enviado.getStatusPedido());
            assertThrows(ValidationException.class, () -> pedidoService.cancelar(idFinal, "cliente", false));
        } finally {
            limparPedidoERestaurarEstoque(pedidoId, droneId, estoqueInicial);
        }
    }

    @Test
    void deveExpirarPedidoPendenteApos24hViaSchedulerDevolvendoEstoque() throws Exception {
        Long droneId = 1L;
        int estoqueInicial = QuarkusTransaction.requiringNew()
                .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
        Long enderecoId = obterPrimeiroEnderecoCliente();

        Long pedidoId = null;
        try {
            CheckoutResponseDTO checkout = checkoutService.finalizar(
                    new CheckoutRequestDTO(enderecoId, List.of(new ItemPedidoRequestDTO(droneId, 1)), "PIX"),
                    "cliente");
            pedidoId = checkout.pedido().id();

            InMemorySink<String> procSink = connector.sink("pagamentos-processamento-out");
            aguardar(() -> !procSink.received().isEmpty());
            connector.source("pagamentos-processamento-in").send(procSink.received().get(0).getPayload());

            final Long idFinal = pedidoId;
            aguardar(() -> QuarkusTransaction.requiringNew().call(() ->
                    pagamentoRepository.findUltimoByPedidoId(idFinal).getStatusPagamento() == StatusPagamento.PENDENTE));
            String asaasId = QuarkusTransaction.requiringNew()
                    .call(() -> pagamentoRepository.findUltimoByPedidoId(idFinal).getAsaasPaymentId());

            // Retroage expiraEm para simular vencimento de 24h
            QuarkusTransaction.requiringNew().run(() -> {
                Pedido p = pedidoRepository.findById(idFinal);
                p.setExpiraEm(LocalDateTime.now().minusMinutes(5));
            });

            connector.sink("estoque-estorno-out").clear();
            int expirados = expiracaoScheduler.expirarPedidosVencidos();
            assertEquals(1, expirados);

            Pedido pedidoExpirado = QuarkusTransaction.requiringNew().call(() -> pedidoRepository.findById(idFinal));
            Pagamento pagExpirado = QuarkusTransaction.requiringNew()
                    .call(() -> pagamentoRepository.findUltimoByPedidoId(idFinal));
            assertEquals(StatusPedido.CANCELADO, pedidoExpirado.getStatusPedido());
            assertEquals(StatusPagamento.EXPIRADO, pagExpirado.getStatusPagamento());
            assertTrue(asaasGateway.getCancelamentos().contains(asaasId));
            assertFalse(connector.sink("estoque-estorno-out").received().isEmpty());
        } finally {
            limparPedidoERestaurarEstoque(pedidoId, droneId, estoqueInicial);
        }
    }

    private Long obterPrimeiroEnderecoCliente() {
        return QuarkusTransaction.requiringNew().call(() -> {
            Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
            return cliente.getEnderecos().get(0).getId();
        });
    }

    private void limparPedidoERestaurarEstoque(Long pedidoId, Long droneId, int estoqueInicial) {
        QuarkusTransaction.requiringNew().run(() -> {
            if (pedidoId != null) {
                Pedido pedido = pedidoRepository.findById(pedidoId);
                if (pedido != null) {
                    pedidoRepository.delete(pedido);
                }
            }
            Drone drone = droneRepository.findById(droneId);
            if (drone != null) {
                drone.setQuantidadeDisponivel(estoqueInicial);
            }
        });
    }

    private void aguardar(BooleanSupplier condicao) throws InterruptedException {
        long limite = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (System.nanoTime() < limite) {
            if (condicao.getAsBoolean()) {
                return;
            }
            Thread.sleep(30);
        }
        assertTrue(condicao.getAsBoolean(), "Condição não satisfeita dentro do timeout esperado");
    }
}
