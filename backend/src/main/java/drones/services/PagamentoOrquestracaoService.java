package drones.services;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import drones.exception.ValidationException;
import drones.mapper.EmailNotificacaoMapper;
import drones.messaging.dto.EstornoEstoqueMessage;
import drones.messaging.dto.ProcessarPagamentoMessage;
import drones.messaging.dto.WebhookPagamentoMessage;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.messaging.event.EstornoEstoqueEvent;
import drones.messaging.event.ProcessarPagamentoEvent;
import drones.model.pedido.Pagamento;
import drones.model.pedido.PagamentoCartao;
import drones.model.pedido.PagamentoPix;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPagamento;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.EventoProcessadoRepository;
import drones.repository.PagamentoRepository;
import drones.repository.PedidoRepository;
import drones.services.AsaasPaymentGateway.AsaasClienteRequest;
import drones.services.AsaasPaymentGateway.AsaasCobrancaRequest;
import drones.services.AsaasPaymentGateway.AsaasCobrancaResult;
import drones.services.AsaasPaymentGateway.AsaasRejectionException;
import drones.services.AsaasPaymentGateway.AsaasStatusResult;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

/**
 * Orquestra criação assíncrona de cobranças no Asaas, webhooks, retentativas na janela de 24h e sincronização.
 */
@ApplicationScoped
public class PagamentoOrquestracaoService implements PagamentoOrquestracaoServiceInterface {

    private static final Logger LOG = Logger.getLogger(PagamentoOrquestracaoService.class);
    private static final String FILA_PROCESSAMENTO = "pagamentos.processamento";
    private static final String FILA_WEBHOOKS = "pagamentos.webhooks";
    private static final DateTimeFormatter PRAZO_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    PagamentoRepository pagamentoRepository;

    @Inject
    EventoProcessadoRepository eventoProcessadoRepository;

    @Inject
    AsaasPaymentGateway asaasGateway;

    @Inject
    CupomServiceInterface cupomService;

    @Inject
    Event<ProcessarPagamentoEvent> processarPagamentoEvent;

    @Inject
    Event<EmailNotificacaoEvent> emailNotificacaoEvent;

    @Inject
    Event<EstornoEstoqueEvent> estornoEstoqueEvent;

    @ConfigProperty(name = "app.frontend.url", defaultValue = "http://localhost:4200")
    String frontendUrl;

    @Override
    @Transactional
    public Pagamento criarTentativaAssincrona(Pedido pedido, String metodoPagamento) {
        if (pedido == null || pedido.getId() == null) {
            throw new ValidationException("Pedido inválido para pagamento", "pedidoId");
        }
        String metodo = normalizarMetodo(metodoPagamento);
        LocalDateTime agora = LocalDateTime.now();

        Pagamento pagamento = "PIX".equals(metodo) ? new PagamentoPix() : new PagamentoCartao();
        pagamento.setPedido(pedido);
        pagamento.setValor(pedido.getValorTotal());
        pagamento.setStatusPagamento(StatusPagamento.PROCESSANDO);
        pagamento.setCriadoEm(agora);
        pagamento.setAtualizadoEm(agora);

        pagamentoRepository.persist(pagamento);
        if (pedido.getPagamentos() != null) {
            pedido.getPagamentos().add(0, pagamento);
        }

        processarPagamentoEvent.fire(new ProcessarPagamentoEvent(
                ProcessarPagamentoMessage.criar(pedido.getId(), pagamento.getId(), metodo)));
        return pagamento;
    }

    @Override
    @Transactional
    public Pagamento retentarPagamento(Long pedidoId, String metodoPagamento, String login, boolean isAdmin) {
        Pedido pedido = validarAcessoPedido(pedidoId, login, isAdmin);
        if (pedido.getStatusPedido() != StatusPedido.PENDENTE) {
            throw new ValidationException("Apenas pedidos pendentes podem receber nova tentativa de pagamento", "statusPedido");
        }
        LocalDateTime agora = LocalDateTime.now();
        if (pedido.getExpiraEm() != null && !pedido.getExpiraEm().isAfter(agora)) {
            throw new ValidationException("O prazo de 24 horas para pagamento deste pedido expirou", "expiraEm");
        }

        List<Pagamento> ativos = pagamentoRepository.findAtivosByPedidoId(pedidoId);
        for (Pagamento ativo : ativos) {
            if (ativo.getStatusPagamento() == StatusPagamento.PROCESSANDO) {
                throw new ValidationException("Já existe uma cobrança em processamento para este pedido", "pedidoId");
            }
        }
        for (Pagamento ativo : ativos) {
            if (ativo.getAsaasPaymentId() != null && !ativo.getAsaasPaymentId().isBlank()) {
                asaasGateway.cancelarCobranca(ativo.getAsaasPaymentId());
            }
            ativo.setStatusPagamento(StatusPagamento.CANCELADO);
            ativo.setAtualizadoEm(agora);
        }

        return criarTentativaAssincrona(pedido, metodoPagamento);
    }

    @Override
    @Transactional
    public Pagamento obterPagamentoAtual(Long pedidoId, String login, boolean isAdmin) {
        validarAcessoPedido(pedidoId, login, isAdmin);
        Pagamento ultimo = pagamentoRepository.findUltimoByPedidoId(pedidoId);
        if (ultimo == null) {
            throw new ValidationException("Nenhum pagamento encontrado para este pedido", "pedidoId");
        }
        return ultimo;
    }

    @Override
    @Transactional
    public boolean executarCriacaoCobranca(ProcessarPagamentoMessage mensagem) {
        if (mensagem == null || mensagem.pedidoId() == null || mensagem.pagamentoId() == null) {
            throw new IllegalArgumentException("Mensagem inválida para criação de cobrança");
        }

        if (eventoProcessadoRepository.jaProcessado(mensagem.eventoId())) {
            LOG.infof("Criação de cobrança ignorada por idempotência (eventoId=%s)", mensagem.eventoId());
            return false;
        }

        Pagamento pagamento = pagamentoRepository.findById(mensagem.pagamentoId());
        if (pagamento == null) {
            LOG.warnf("Pagamento não encontrado para criação de cobrança (pagamentoId=%d)", mensagem.pagamentoId());
            eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_PROCESSAMENTO);
            return false;
        }

        Pedido pedido = pagamento.getPedido();
        if (pagamento.getStatusPagamento() != StatusPagamento.PROCESSANDO
                || pedido == null
                || pedido.getStatusPedido() != StatusPedido.PENDENTE) {
            LOG.infof("Pagamento #%d não está mais apto para criação de cobrança (status=%s)",
                    pagamento.getId(), pagamento.getStatusPagamento());
            eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_PROCESSAMENTO);
            return false;
        }

        Usuario usuario = pedido.getUsuario();
        LocalDateTime agora = LocalDateTime.now();

        try {
            String customerId = usuario.getAsaasCustomerId();
            if (customerId == null || customerId.isBlank()) {
                customerId = asaasGateway.criarOuObterCliente(new AsaasClienteRequest(
                        usuario.getNomeCompleto(),
                        usuario.getCpf(),
                        usuario.getEmail(),
                        usuario.getTelefone(),
                        "usuario:" + usuario.getId()));
                usuario.setAsaasCustomerId(customerId);
            }

            String billingType = "PIX".equals(pagamento.getMetodo()) ? "PIX" : "CREDIT_CARD";
            AsaasCobrancaResult resultado = asaasGateway.criarCobranca(new AsaasCobrancaRequest(
                    customerId,
                    billingType,
                    pagamento.getValor(),
                    LocalDate.now().plusDays(1),
                    "Pedido #" + pedido.getId() + " - Skyline Drones",
                    "pedido:" + pedido.getId() + ":pagamento:" + pagamento.getId()));

            pagamento.setAsaasPaymentId(resultado.asaasPaymentId());
            pagamento.setInvoiceUrl(resultado.invoiceUrl());
            pagamento.setStatusPagamento(StatusPagamento.PENDENTE);
            pagamento.setAtualizadoEm(agora);

            if (pagamento instanceof PagamentoPix pix) {
                pix.setPixQrCodeBase64(resultado.pixQrCodeBase64());
                pix.setPixCopiaECola(resultado.pixCopiaECola());
                pix.setChavePix(resultado.pixCopiaECola());
                pix.setPixExpiracao(resultado.pixExpiracao());
            }

            eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_PROCESSAMENTO);
            LOG.infof("Cobrança Asaas criada (pedidoId=%d, pagamentoId=%d, asaasPaymentId=%s)",
                    pedido.getId(), pagamento.getId(), resultado.asaasPaymentId());
            return true;
        } catch (AsaasRejectionException ex) {
            registrarRecusaPagamento(pedido, pagamento, ex.getMessage(), agora);
            eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_PROCESSAMENTO);
            LOG.warnf("Cobrança recusada pelo Asaas (pedidoId=%d, pagamentoId=%d, motivo=%s)",
                    pedido.getId(), pagamento.getId(), ex.getMessage());
            return true;
        }
    }

    @Override
    @Transactional
    public boolean processarEventoWebhook(WebhookPagamentoMessage mensagem) {
        if (mensagem == null || mensagem.asaasPaymentId() == null || mensagem.asaasPaymentId().isBlank()) {
            throw new IllegalArgumentException("Evento de webhook inválido: asaasPaymentId obrigatório");
        }

        if (eventoProcessadoRepository.jaProcessado(mensagem.eventoId())) {
            LOG.infof("Webhook ignorado por idempotência (eventoId=%s, asaasPaymentId=%s)",
                    mensagem.eventoId(), mensagem.asaasPaymentId());
            return false;
        }

        Pagamento pagamento = pagamentoRepository.findByAsaasPaymentId(mensagem.asaasPaymentId());
        if (pagamento == null) {
            LOG.warnf("Pagamento não localizado para asaasPaymentId=%s (eventoId=%s)",
                    mensagem.asaasPaymentId(), mensagem.eventoId());
            eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_WEBHOOKS);
            return false;
        }

        Pedido pedido = pagamento.getPedido();
        LocalDateTime agora = LocalDateTime.now();
        String tipo = normalizarTexto(mensagem.tipoEvento());
        String status = normalizarTexto(mensagem.statusAsaas());

        if (isEventoAprovacao(tipo, status)) {
            if (pedido.getStatusPedido() == StatusPedido.PENDENTE) {
                pagamento.setStatusPagamento(StatusPagamento.APROVADO);
                pagamento.setPagoEm(agora);
                pagamento.setAtualizadoEm(agora);
                pedido.setStatusPedido(StatusPedido.PAGO);

                if (temEmailValido(pedido)) {
                    emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                            EmailNotificacaoMapper.paraPedidoConfirmado(
                                    pedido,
                                    nomeMetodoLegivel(pagamento.getMetodo()),
                                    frontendUrl + "/minha-conta/pedidos/" + pedido.getId())));
                }
            }
        } else if (isEventoRecusa(tipo, status)) {
            if (pedido.getStatusPedido() == StatusPedido.PENDENTE
                    && (pagamento.getStatusPagamento() == StatusPagamento.PROCESSANDO
                            || pagamento.getStatusPagamento() == StatusPagamento.PENDENTE)) {
                String motivo = mensagem.motivo() != null && !mensagem.motivo().isBlank()
                        ? mensagem.motivo()
                        : "Pagamento recusado ou vencido no gateway";
                registrarRecusaPagamento(pedido, pagamento, motivo, agora);
            }
        } else if (isEventoEstorno(tipo, status)) {
            pagamento.setStatusPagamento(StatusPagamento.ESTORNADO);
            pagamento.setAtualizadoEm(agora);
            if (pedido.getStatusPedido() != StatusPedido.CANCELADO) {
                pedido.setStatusPedido(StatusPedido.CANCELADO);
                cupomService.estornarUsoPorPedido(pedido.getId());
                String motivoEstorno = "Estorno confirmado pelo gateway de pagamento";
                estornoEstoqueEvent.fire(new EstornoEstoqueEvent(
                        EstornoEstoqueMessage.criar(pedido.getId(), motivoEstorno)));
                if (temEmailValido(pedido)) {
                    emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                            EmailNotificacaoMapper.paraPedidoCancelado(
                                    pedido,
                                    motivoEstorno,
                                    frontendUrl + "/catalogo")));
                }
            }
        } else if (isEventoCancelado(tipo, status)) {
            if (pagamento.getStatusPagamento() == StatusPagamento.PROCESSANDO
                    || pagamento.getStatusPagamento() == StatusPagamento.PENDENTE) {
                pagamento.setStatusPagamento(StatusPagamento.CANCELADO);
                pagamento.setAtualizadoEm(agora);
            }
        }

        eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_WEBHOOKS);
        LOG.infof("Webhook processado (eventoId=%s, tipo=%s, asaasPaymentId=%s, pedidoStatus=%s)",
                mensagem.eventoId(), mensagem.tipoEvento(), mensagem.asaasPaymentId(), pedido.getStatusPedido());
        return true;
    }

    @Override
    @Transactional
    public Pedido sincronizarStatusComGateway(Long pedidoId, String login, boolean isAdmin) {
        Pedido pedido = validarAcessoPedido(pedidoId, login, isAdmin);
        List<Pagamento> pagamentos = pagamentoRepository.findByPedidoIdOrderByIdDesc(pedidoId);
        Pagamento pagamento = pagamentos.stream()
                .filter(p -> p.getAsaasPaymentId() != null && !p.getAsaasPaymentId().isBlank())
                .findFirst()
                .orElseThrow(() -> new ValidationException(
                        "Nenhuma cobrança vinculada ao gateway encontrada para este pedido",
                        "pedidoId"));

        AsaasStatusResult statusResult = asaasGateway.consultarCobranca(pagamento.getAsaasPaymentId());
        if (statusResult.invoiceUrl() != null && !statusResult.invoiceUrl().isBlank()) {
            pagamento.setInvoiceUrl(statusResult.invoiceUrl());
        }

        String statusNormalizado = normalizarTexto(statusResult.status());
        String tipoEvento = mapearStatusAsaasParaEvento(statusNormalizado);
        if (tipoEvento != null) {
            processarEventoWebhook(new WebhookPagamentoMessage(
                    "sync:" + statusResult.asaasPaymentId() + ":" + statusNormalizado,
                    tipoEvento,
                    statusResult.asaasPaymentId(),
                    statusResult.status(),
                    null));
        }

        pedido.getPagamentos().size();
        return pedido;
    }

    private void registrarRecusaPagamento(
            Pedido pedido,
            Pagamento pagamento,
            String motivo,
            LocalDateTime agora) {
        LocalDateTime novoPrazo = agora.plusHours(24);
        pagamento.setStatusPagamento(StatusPagamento.RECUSADO);
        pagamento.setMotivoRecusa(motivo);
        pagamento.setAtualizadoEm(agora);
        pedido.setExpiraEm(novoPrazo);

        if (temEmailValido(pedido)) {
            emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMapper.paraPagamentoRecusado(
                            pedido,
                            nomeMetodoLegivel(pagamento.getMetodo()),
                            motivo,
                            novoPrazo.format(PRAZO_FORMATTER),
                            frontendUrl + "/minha-conta/pedidos/" + pedido.getId())));
        }
    }

    private Pedido validarAcessoPedido(Long pedidoId, String login, boolean isAdmin) {
        if (pedidoId == null || pedidoId <= 0) {
            throw new ValidationException("Id do pedido inválido", "pedidoId");
        }
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        Pedido pedido = pedidoRepository.findById(pedidoId);
        if (pedido == null || (!isAdmin && (pedido.getUsuario() == null || !pedido.getUsuario().getLogin().equals(login)))) {
            throw new ValidationException("Pedido não encontrado ou não pertence ao usuário", "pedidoId");
        }
        return pedido;
    }

    private static String normalizarMetodo(String metodoPagamento) {
        if (metodoPagamento == null) {
            throw new ValidationException("A forma de pagamento deve ser PIX ou CARTAO", "metodoPagamento");
        }
        String normalizado = metodoPagamento.trim().toUpperCase(Locale.ROOT);
        if (!"PIX".equals(normalizado) && !"CARTAO".equals(normalizado)) {
            throw new ValidationException("A forma de pagamento deve ser PIX ou CARTAO", "metodoPagamento");
        }
        return normalizado;
    }

    private static String nomeMetodoLegivel(String metodo) {
        return "PIX".equals(metodo) ? "PIX" : "Cartão de Crédito";
    }

    private static boolean temEmailValido(Pedido pedido) {
        return pedido.getUsuario() != null
                && pedido.getUsuario().getEmail() != null
                && !pedido.getUsuario().getEmail().isBlank();
    }

    private static String normalizarTexto(String valor) {
        return valor == null ? "" : valor.trim().toUpperCase(Locale.ROOT);
    }

    private static boolean isEventoAprovacao(String tipo, String status) {
        return "PAYMENT_RECEIVED".equals(tipo)
                || "PAYMENT_CONFIRMED".equals(tipo)
                || "RECEIVED".equals(status)
                || "CONFIRMED".equals(status)
                || "RECEIVED_IN_CASH".equals(status);
    }

    private static boolean isEventoRecusa(String tipo, String status) {
        return "PAYMENT_REFUSED".equals(tipo)
                || "PAYMENT_OVERDUE".equals(tipo)
                || "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED".equals(tipo)
                || "PAYMENT_REPROVED_BY_RISK_ANALYSIS".equals(tipo)
                || "OVERDUE".equals(status)
                || "REFUSED".equals(status);
    }

    private static boolean isEventoEstorno(String tipo, String status) {
        return "PAYMENT_REFUNDED".equals(tipo)
                || "PAYMENT_PARTIALLY_REFUNDED".equals(tipo)
                || "REFUNDED".equals(status);
    }

    private static boolean isEventoCancelado(String tipo, String status) {
        return "PAYMENT_DELETED".equals(tipo) || "DELETED".equals(status);
    }

    private static String mapearStatusAsaasParaEvento(String statusNormalizado) {
        return switch (statusNormalizado) {
            case "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH" -> "PAYMENT_CONFIRMED";
            case "OVERDUE" -> "PAYMENT_OVERDUE";
            case "REFUSED" -> "PAYMENT_REFUSED";
            case "REFUNDED" -> "PAYMENT_REFUNDED";
            case "DELETED" -> "PAYMENT_DELETED";
            default -> null;
        };
    }
}
