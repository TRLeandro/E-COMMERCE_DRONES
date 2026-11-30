package drones.messaging;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

import org.eclipse.microprofile.reactive.messaging.Message;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.dto.pedidos.CheckoutRequestDTO;
import drones.dto.pedidos.CheckoutResponseDTO;
import drones.dto.pedidos.ItemPedidoRequestDTO;
import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.EstornoEstoqueMessage;
import drones.messaging.dto.TipoEmailNotificacao;
import drones.model.drones.Drone;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.DroneRepository;
import drones.repository.EventoProcessadoRepository;
import drones.repository.PedidoRepository;
import drones.repository.UsuarioRepository;
import drones.services.CheckoutService;
import drones.services.PedidoService;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySink;
import io.smallrye.reactive.messaging.memory.InMemorySource;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class EstornoEstoqueConsumerTest {

    @Inject
    CheckoutService checkoutService;

    @Inject
    PedidoService pedidoService;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    EventoProcessadoRepository eventoProcessadoRepository;

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    ObjectMapper objectMapper;

    @BeforeEach
    void limparSinks() {
        connector.sink("estoque-estorno-out").clear();
        connector.sink("notificacoes-email-out").clear();
    }

    @Test
    void devePublicarEstornoAoCancelarPedidoERestaurarEstoqueIdempotentemente() throws Exception {
        Long droneId = 1L;
        int quantidadeComprada = 2;

        int estoqueInicial = QuarkusTransaction.requiringNew().call(() -> {
            Drone drone = droneRepository.findById(droneId);
            return drone.getQuantidadeDisponivel();
        });

        Long enderecoId = QuarkusTransaction.requiringNew().call(() -> {
            Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
            return cliente.getEnderecos().get(0).getId();
        });

        Long pedidoId = null;
        try {
            CheckoutResponseDTO checkout = checkoutService.finalizar(
                    new CheckoutRequestDTO(
                            enderecoId,
                            List.of(new ItemPedidoRequestDTO(droneId, quantidadeComprada)),
                            "PIX"),
                    "cliente");
            pedidoId = checkout.pedido().id();

            int estoquePosCheckout = QuarkusTransaction.requiringNew()
                    .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
            assertEquals(estoqueInicial - quantidadeComprada, estoquePosCheckout);

            InMemorySink<String> emailSink = connector.sink("notificacoes-email-out");
            aguardar(() -> !emailSink.received().isEmpty());
            EmailNotificacaoMessage emailRecebido = objectMapper.readValue(
                    emailSink.received().get(0).getPayload(),
                    EmailNotificacaoMessage.class);
            assertEquals(TipoEmailNotificacao.PEDIDO_RECEBIDO, emailRecebido.tipo());

            emailSink.clear();
            InMemorySink<String> estornoSink = connector.sink("estoque-estorno-out");
            estornoSink.clear();

            Pedido pedidoCancelado = pedidoService.cancelar(pedidoId, "cliente");
            assertEquals(StatusPedido.CANCELADO, pedidoCancelado.getStatusPedido());
            assertFalse(pedidoCancelado.isEstoqueEstornado());

            aguardar(() -> !estornoSink.received().isEmpty() && !emailSink.received().isEmpty());

            String estornoPayload = estornoSink.received().get(0).getPayload();
            EstornoEstoqueMessage estornoMsg = objectMapper.readValue(estornoPayload, EstornoEstoqueMessage.class);
            assertEquals(pedidoId, estornoMsg.pedidoId());

            EmailNotificacaoMessage emailCancelamento = objectMapper.readValue(
                    emailSink.received().get(0).getPayload(),
                    EmailNotificacaoMessage.class);
            assertEquals(TipoEmailNotificacao.PEDIDO_CANCELADO, emailCancelamento.tipo());

            InMemorySource<String> estornoSource = connector.source("estoque-estorno-in");
            estornoSource.send(estornoPayload);

            final Long pedidoIdFinal = pedidoId;
            aguardar(() -> QuarkusTransaction.requiringNew()
                    .call(() -> eventoProcessadoRepository.jaProcessado(estornoMsg.eventoId())));

            int estoqueRestaurado = QuarkusTransaction.requiringNew()
                    .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
            boolean flagEstornado = QuarkusTransaction.requiringNew()
                    .call(() -> pedidoRepository.findById(pedidoIdFinal).isEstoqueEstornado());

            assertEquals(estoqueInicial, estoqueRestaurado);
            assertTrue(flagEstornado);

            // Reentrega com mesmo eventoId não pode incrementar estoque novamente
            CompletableFuture<Void> ackDuplicado = new CompletableFuture<>();
            InMemorySource<Message<String>> estornoMsgSource = connector.source("estoque-estorno-in");
            estornoMsgSource.send(Message.of(
                    estornoPayload,
                    () -> {
                        ackDuplicado.complete(null);
                        return CompletableFuture.completedFuture(null);
                    },
                    erro -> {
                        ackDuplicado.completeExceptionally(erro);
                        return CompletableFuture.completedFuture(null);
                    }));
            ackDuplicado.get(5, TimeUnit.SECONDS);

            int estoqueAposDuplicado = QuarkusTransaction.requiringNew()
                    .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
            assertEquals(estoqueInicial, estoqueAposDuplicado);
        } finally {
            if (pedidoId != null) {
                final Long idParaLimpar = pedidoId;
                QuarkusTransaction.requiringNew().run(() -> {
                    Pedido pedido = pedidoRepository.findById(idParaLimpar);
                    if (pedido != null) {
                        if (!pedido.isEstoqueEstornado()) {
                            Drone drone = droneRepository.findById(droneId);
                            drone.setQuantidadeDisponivel(estoqueInicial);
                        }
                        pedidoRepository.delete(pedido);
                    }
                });
            }
        }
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
