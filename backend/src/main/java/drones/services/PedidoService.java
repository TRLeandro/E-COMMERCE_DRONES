package drones.services;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.TreeSet;

import drones.dto.frete.CalculoFreteResponseDTO;
import drones.dto.frete.OpcaoFreteResponseDTO;
import drones.exception.ValidationException;
import drones.mapper.EmailNotificacaoMapper;
import drones.messaging.dto.EstornoEstoqueMessage;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.messaging.event.EstornoEstoqueEvent;
import drones.model.drones.Drone;
import drones.model.fornecedor.Endereco;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.ModalidadeFrete;
import drones.model.pedido.Pagamento;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPagamento;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.DroneRepository;
import drones.repository.PagamentoRepository;
import drones.repository.PedidoRepository;

@ApplicationScoped
public class PedidoService implements PedidoServiceInterface {

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    AdminServiceInterface usuarioService;

    @Inject
    PagamentoRepository pagamentoRepository;

    @Inject
    AsaasPaymentGateway asaasGateway;

    @Inject
    FreteServiceInterface freteService;

    @Inject
    CupomServiceInterface cupomService;

    @Inject
    Event<EmailNotificacaoEvent> emailNotificacaoEvent;

    @Inject
    Event<EstornoEstoqueEvent> estornoEstoqueEvent;

    @ConfigProperty(name = "app.frontend.url", defaultValue = "http://localhost:4200")
    String frontendUrl;

    @Override
    @Transactional
    public Pedido criar(Usuario usuario, Pedido pedido) {
        return criarComEndereco(usuario, pedido, null, ModalidadeFrete.ECONOMICO, null);
    }

    @Override
    @Transactional
    public Pedido criar(Usuario usuario, Pedido pedido, Long enderecoId) {
        return criarComEndereco(usuario, pedido, enderecoId, ModalidadeFrete.ECONOMICO, null);
    }

    @Override
    @Transactional
    public Pedido criar(
            Usuario usuario,
            Pedido pedido,
            Long enderecoId,
            ModalidadeFrete modalidadeFrete,
            String codigoCupom) {
        return criarComEndereco(usuario, pedido, enderecoId, modalidadeFrete, codigoCupom);
    }

    private Pedido criarComEndereco(
            Usuario usuario,
            Pedido pedido,
            Long enderecoId,
            ModalidadeFrete modalidadeFrete,
            String codigoCupom) {
        if (usuario.getNomeCompleto() == null || usuario.getNomeCompleto().isBlank()) {
            throw new ValidationException("Nome completo é obrigatório");
        }

        if (usuario.getCpf() == null || usuario.getCpf().isBlank()) {
            throw new ValidationException("CPF é obrigatório");
        }

        if (usuario.getEnderecos() == null || usuario.getEnderecos().isEmpty()) {
            throw new ValidationException("Usuário deve possuir endereço");
        }

        if (pedido.getItens() == null || pedido.getItens().isEmpty()) {
            throw new ValidationException("O pedido precisa possui pelo menos 1 item");
        }

        Endereco enderecoEntrega = usuario.getEnderecos().stream()
                .filter(endereco -> enderecoId != null
                        ? Objects.equals(endereco.getId(), enderecoId)
                        : endereco.isPrincipal())
                .findFirst()
                .orElseThrow(() -> new ValidationException(
                        enderecoId == null
                                ? "O cliente precisa possuir um endereço principal"
                                : "O endereço selecionado não pertence ao cliente",
                        "enderecoId"));

        bloquearDronesDoPedido(pedido);
        for (ItemPedido item : pedido.getItens()) {
            if (item.getDrone() == null) {
                throw new ValidationException("Drone do item não foi encontrado", "droneId");
            }
            if (item.getQuantidade() <= 0) {
                throw new ValidationException("A quantidade deve ser maior que zero", "quantidade");
            }
            if (item.getDrone().getQuantidadeDisponivel() - item.getQuantidade() < 0) {
                throw new ValidationException(
                        "Quantidade solicitada para o drone id: " + item.getDrone().getId()
                                + " excede a quantidade disponível em estoque (disponível: "
                                + item.getDrone().getQuantidadeDisponivel() + ")");
            }
            item.getDrone().setQuantidadeDisponivel(item.getDrone().getQuantidadeDisponivel() - item.getQuantidade());
        }

        pedido.setUsuario(usuario);
        LocalDateTime agora = LocalDateTime.now();
        pedido.getItens().forEach(item -> aplicarPromocao(item, agora));
        pedido.getItens().forEach(item -> item.setPedido(pedido));

        double subtotalItens = BigDecimal.valueOf(
                pedido.getItens().stream().mapToDouble(ItemPedido::getSubtotal).sum())
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();

        ModalidadeFrete modalidadeEfetiva = modalidadeFrete != null ? modalidadeFrete : ModalidadeFrete.ECONOMICO;
        CalculoFreteResponseDTO calculoFrete = freteService.calcularParaItens(
                enderecoEntrega.getCep(),
                pedido.getItens(),
                subtotalItens);
        OpcaoFreteResponseDTO opcaoFrete = freteService.selecionarModalidade(calculoFrete, modalidadeEfetiva);

        pedido.setSubtotalItens(subtotalItens);
        pedido.setModalidadeFrete(modalidadeEfetiva);
        pedido.setValorFrete(opcaoFrete.valor());
        pedido.setPrazoEntregaDias(opcaoFrete.prazoDiasUteis());
        pedido.setValorDesconto(0.0);
        pedido.setCupom(null);
        pedido.setCupomCodigo(null);

        CupomServiceInterface.ResultadoAplicacaoCupom resultadoCupom = null;
        if (codigoCupom != null && !codigoCupom.isBlank()) {
            resultadoCupom = cupomService.validarECalcularParaPedido(
                    codigoCupom,
                    usuario,
                    subtotalItens,
                    calculoFrete,
                    modalidadeEfetiva,
                    true);
            pedido.setCupom(resultadoCupom.cupom());
            pedido.setCupomCodigo(resultadoCupom.cupom().getCodigo());
            pedido.setValorDesconto(resultadoCupom.valorDesconto());
        }

        pedido.calcularValorTotal();
        pedido.setStatusPedido(StatusPedido.PENDENTE);
        pedido.setDataPedido(agora);
        pedido.setExpiraEm(agora.plusHours(24));
        pedido.setRuaEntrega(enderecoEntrega.getRua());
        pedido.setBairroEntrega(enderecoEntrega.getBairro());
        pedido.setCidadeEntrega(enderecoEntrega.getCidade().getNome());
        pedido.setEstadoEntrega(enderecoEntrega.getCidade().getEstado().getNome());
        pedido.setCepEntrega(enderecoEntrega.getCep());
        pedidoRepository.persist(pedido);

        if (resultadoCupom != null) {
            cupomService.registrarUsoNoPedido(
                    resultadoCupom.cupom(),
                    usuario,
                    pedido,
                    resultadoCupom.valorDesconto());
        }

        if (usuario.getEmail() != null && !usuario.getEmail().isBlank()) {
            emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMapper.paraPedidoRecebido(
                            pedido,
                            "PIX ou Cartão",
                            "24 horas",
                            frontendUrl + "/minha-conta")));
        }

        return pedido;
    }

    private void bloquearDronesDoPedido(Pedido pedido) {
        TreeSet<Long> droneIds = new TreeSet<>();
        for (ItemPedido item : pedido.getItens()) {
            if (item.getDrone() != null && item.getDrone().getId() != null) {
                droneIds.add(item.getDrone().getId());
            }
        }

        Map<Long, Drone> dronesBloqueados = new HashMap<>();
        for (Long droneId : droneIds) {
            Drone drone = droneRepository.findByIdForUpdate(droneId);
            if (drone == null) {
                throw new ValidationException("Drone não encontrado", "droneId");
            }
            dronesBloqueados.put(droneId, drone);
        }

        for (ItemPedido item : pedido.getItens()) {
            if (item.getDrone() != null && item.getDrone().getId() != null) {
                item.setDrone(dronesBloqueados.get(item.getDrone().getId()));
            }
        }
    }

    private void aplicarPromocao(ItemPedido item, LocalDateTime agora) {
        double precoOriginal = item.getDrone().getPreco();
        item.setPrecoUnitario(precoOriginal);

        if (item.getDrone().getPromocao() == null) {
            return;
        }

        var promocao = item.getDrone().getPromocao();
        if (promocao.getDataInicio() == null || promocao.getDataFim() == null
                || agora.isBefore(promocao.getDataInicio())
                || agora.isAfter(promocao.getDataFim())
                || promocao.getPercentualDesconto() == null) {
            return;
        }

        double percentual = promocao.getPercentualDesconto().doubleValue();
        item.setPrecoUnitario(precoOriginal * (1 - percentual / 100));
    }

    @Override
    @Transactional
    public Pedido buscarPorId(Long id) {
        if (id == null || id <= 0) {
            throw new ValidationException("O id do pedido é obrigatório e deve ser maior que zero");
        }
        Pedido pedido = pedidoRepository.findById(id);
        if (pedido == null) {
            throw new ValidationException("Pedido não encontrado para o id informado");
        }
        inicializarAssociacoes(pedido);
        return pedido;
    }

    @Override
    @Transactional
    public List<Pedido> buscarTodos() {
        return buscarTodos(0, 10);
    }

    @Override
    @Transactional
    public List<Pedido> buscarTodos(int page, int pageSize) {
        List<Pedido> pedidos = pedidoRepository.findAllOrdenadoPorDataDesc().page(page, pageSize).list();
        pedidos.forEach(this::inicializarAssociacoes);
        return pedidos;
    }

    @Override
    @Transactional
    public List<Pedido> buscarTodos(int page, int pageSize, String status) {
        if (status == null || status.isBlank()) {
            return buscarTodos(page, pageSize);
        }
        StatusPedido statusPedido = validarStatus(status);
        List<Pedido> pedidos = pedidoRepository.findByStatusOrdenadoPorDataDesc(statusPedido).page(page, pageSize).list();
        pedidos.forEach(this::inicializarAssociacoes);
        return pedidos;
    }

    @Override
    public long count() {
        return pedidoRepository.count();
    }

    @Override
    public long count(String status) {
        if (status == null || status.isBlank()) {
            return count();
        }
        StatusPedido statusPedido = validarStatus(status);
        return pedidoRepository.findByStatusOrdenadoPorDataDesc(statusPedido).count();
    }

    @Override
    @Transactional
    public boolean deletar(Long id, String login) {
        Pedido pedido = pedidoRepository.findById(id);
        if (pedido == null) {
            return false;
        }
        if (pedido.getUsuario() == null || !pedido.getUsuario().getLogin().equals(login)) {
            return false;
        }
        pedidoRepository.delete(pedido);
        return true;
    }

    @Override
    @Transactional
    public List<Pedido> buscarPorUsuarioId(Long usuarioId) {
        return buscarPorUsuarioId(usuarioId, 0, 10);
    }

    @Override
    @Transactional
    public List<Pedido> buscarPorUsuarioId(Long usuarioId, int page, int pageSize) {
        List<Pedido> pedidos = pedidoRepository.findByUsuarioIdOrdenadoPorDataDesc(usuarioId).page(page, pageSize).list();
        pedidos.forEach(this::inicializarAssociacoes);
        return pedidos;
    }

    @Override
    public long countPorUsuarioId(Long usuarioId) {
        return pedidoRepository.findByUsuarioId(usuarioId).count();
    }

    @Override
    @Transactional
    public Pedido cancelar(Long id, String login) {
        return cancelar(id, login, false);
    }

    @Override
    @Transactional
    public Pedido cancelar(Long id, String login, boolean isAdmin) {
        Pedido pedido = pedidoRepository.findById(id);
        if (pedido == null
                || (!isAdmin && (pedido.getUsuario() == null || !pedido.getUsuario().getLogin().equals(login)))) {
            throw new ValidationException("Pedido não encontrado para o usuário ou não existe");
        }
        if (pedido.getStatusPedido() == StatusPedido.CANCELADO) {
            throw new ValidationException("Pedido já está cancelado");
        }
        if (pedido.getStatusPedido() == StatusPedido.ENVIADO
                || pedido.getStatusPedido() == StatusPedido.ENTREGUE) {
            throw new ValidationException("Pedido já enviado ou entregue não pode ser cancelado", "statusPedido");
        }

        LocalDateTime agora = LocalDateTime.now();
        String motivoCancelamento = isAdmin
                ? "Cancelamento realizado pelo administrador"
                : "Cancelamento solicitado pelo usuário";

        if (pedido.getStatusPedido() == StatusPedido.PENDENTE) {
            List<Pagamento> ativos = pagamentoRepository.findAtivosByPedidoId(pedido.getId());
            for (Pagamento ativo : ativos) {
                if (ativo.getAsaasPaymentId() != null && !ativo.getAsaasPaymentId().isBlank()) {
                    asaasGateway.cancelarCobranca(ativo.getAsaasPaymentId());
                }
                ativo.setStatusPagamento(StatusPagamento.CANCELADO);
                ativo.setAtualizadoEm(agora);
            }
        } else if (pedido.getStatusPedido() == StatusPedido.PAGO
                || pedido.getStatusPedido() == StatusPedido.EM_SEPARACAO) {
            Pagamento aprovado = pagamentoRepository.findAprovadoByPedidoId(pedido.getId());
            if (aprovado != null) {
                if (aprovado.getAsaasPaymentId() != null && !aprovado.getAsaasPaymentId().isBlank()) {
                    asaasGateway.estornarCobranca(
                            aprovado.getAsaasPaymentId(),
                            aprovado.getValor(),
                            "Estorno referente ao cancelamento do pedido #" + pedido.getId());
                    aprovado.setStatusPagamento(StatusPagamento.ESTORNADO);
                    motivoCancelamento = motivoCancelamento + " (estorno financeiro solicitado)";
                } else {
                    aprovado.setStatusPagamento(StatusPagamento.CANCELADO);
                }
                aprovado.setAtualizadoEm(agora);
            }
        }

        pedido.setStatusPedido(StatusPedido.CANCELADO);
        pedidoRepository.persist(pedido);
        cupomService.estornarUsoPorPedido(pedido.getId());
        inicializarAssociacoes(pedido);

        estornoEstoqueEvent.fire(new EstornoEstoqueEvent(
                EstornoEstoqueMessage.criar(pedido.getId(), motivoCancelamento)));

        if (pedido.getUsuario() != null
                && pedido.getUsuario().getEmail() != null
                && !pedido.getUsuario().getEmail().isBlank()) {
            emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMapper.paraPedidoCancelado(
                            pedido,
                            motivoCancelamento,
                            frontendUrl + "/catalogo")));
        }

        return pedido;
    }

    @Override
    @Transactional
    public Pedido expirarPedido(Long pedidoId) {
        Pedido pedido = pedidoRepository.findById(pedidoId);
        LocalDateTime agora = LocalDateTime.now();
        if (pedido == null
                || pedido.getStatusPedido() != StatusPedido.PENDENTE
                || pedido.getExpiraEm() == null
                || pedido.getExpiraEm().isAfter(agora)) {
            return null;
        }

        List<Pagamento> ativos = pagamentoRepository.findAtivosByPedidoId(pedido.getId());
        for (Pagamento ativo : ativos) {
            if (ativo.getAsaasPaymentId() != null && !ativo.getAsaasPaymentId().isBlank()) {
                asaasGateway.cancelarCobranca(ativo.getAsaasPaymentId());
            }
            ativo.setStatusPagamento(StatusPagamento.EXPIRADO);
            ativo.setAtualizadoEm(agora);
        }

        String motivo = "Prazo de 24 horas para pagamento expirado";
        pedido.setStatusPedido(StatusPedido.CANCELADO);
        pedidoRepository.persist(pedido);
        cupomService.estornarUsoPorPedido(pedido.getId());
        inicializarAssociacoes(pedido);

        estornoEstoqueEvent.fire(new EstornoEstoqueEvent(
                EstornoEstoqueMessage.criar(pedido.getId(), motivo)));

        if (pedido.getUsuario() != null
                && pedido.getUsuario().getEmail() != null
                && !pedido.getUsuario().getEmail().isBlank()) {
            emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMapper.paraPedidoCancelado(
                            pedido,
                            motivo,
                            frontendUrl + "/catalogo")));
        }

        return pedido;
    }

    @Override
    @Transactional
    public Pedido atualizarStatusLogistico(Long pedidoId, StatusPedido novoStatus, String codigoRastreio) {
        if (pedidoId == null || pedidoId <= 0) {
            throw new ValidationException("Id do pedido inválido", "id");
        }
        if (novoStatus == null) {
            throw new ValidationException("Novo status é obrigatório", "statusPedido");
        }

        Pedido pedido = pedidoRepository.findById(pedidoId);
        if (pedido == null) {
            throw new ValidationException("Pedido não encontrado", "id");
        }

        StatusPedido atual = pedido.getStatusPedido();
        LocalDateTime agora = LocalDateTime.now();

        switch (novoStatus) {
            case EM_SEPARACAO -> {
                if (atual != StatusPedido.PAGO) {
                    throw new ValidationException(
                            "Apenas pedidos com status PAGO podem avançar para EM_SEPARACAO",
                            "statusPedido");
                }
                pedido.setStatusPedido(StatusPedido.EM_SEPARACAO);
            }
            case ENVIADO -> {
                if (atual != StatusPedido.PAGO && atual != StatusPedido.EM_SEPARACAO) {
                    throw new ValidationException(
                            "Apenas pedidos PAGO ou EM_SEPARACAO podem ser marcados como ENVIADO",
                            "statusPedido");
                }
                pedido.setStatusPedido(StatusPedido.ENVIADO);
                pedido.setEnviadoEm(agora);
                if (codigoRastreio != null && !codigoRastreio.isBlank()) {
                    pedido.setCodigoRastreio(codigoRastreio.trim());
                }
                if (pedido.getUsuario() != null
                        && pedido.getUsuario().getEmail() != null
                        && !pedido.getUsuario().getEmail().isBlank()) {
                    emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                            EmailNotificacaoMapper.paraPedidoEnviado(
                                    pedido,
                                    frontendUrl + "/minha-conta")));
                }
            }
            case ENTREGUE -> {
                if (atual != StatusPedido.ENVIADO) {
                    throw new ValidationException(
                            "Apenas pedidos com status ENVIADO podem ser marcados como ENTREGUE",
                            "statusPedido");
                }
                pedido.setStatusPedido(StatusPedido.ENTREGUE);
                pedido.setEntregueEm(agora);
                if (pedido.getUsuario() != null
                        && pedido.getUsuario().getEmail() != null
                        && !pedido.getUsuario().getEmail().isBlank()) {
                    emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                            EmailNotificacaoMapper.paraPedidoEntregue(
                                    pedido,
                                    frontendUrl + "/minha-conta")));
                }
            }
            default -> throw new ValidationException(
                    "Transição logística permitida apenas para EM_SEPARACAO, ENVIADO ou ENTREGUE",
                    "statusPedido");
        }

        inicializarAssociacoes(pedido);
        return pedido;
    }

    @Override
    @Transactional
    public List<Pedido> findByStatus(String status, String login) {
        return findByStatus(status, login, 0, 10);
    }

    @Override
    @Transactional
    public List<Pedido> findByStatus(String status, String login, int page, int pageSize) {
        Long userId = usuarioService.buscarPorLogin(login).getId();
        StatusPedido statusPedido = validarStatus(status);
        List<Pedido> pedidos = pedidoRepository.findByStatusAndUserId(statusPedido, userId).page(page, pageSize).list();
        pedidos.forEach(this::inicializarAssociacoes);
        return pedidos;
    }

    @Override
    public long countByStatus(String status, String login) {
        Long userId = usuarioService.buscarPorLogin(login).getId();
        StatusPedido statusPedido = validarStatus(status);
        return pedidoRepository.findByStatusAndUserId(statusPedido, userId).count();
    }

    private StatusPedido validarStatus(String status) {
        if (status == null || status.isBlank()) {
            throw new ValidationException("Status é obrigatório");
        }
        try {
            return StatusPedido.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ValidationException(
                    "Status inválido. Valores permitidos: PENDENTE, PAGO, EM_SEPARACAO, ENVIADO, ENTREGUE, CANCELADO");
        }
    }

    @Override
    @Transactional
    public List<Pedido> listarPedidosPendentes() {
        return listarPedidosPendentes(0, 10);
    }

    @Override
    @Transactional
    public List<Pedido> listarPedidosPendentes(int page, int pageSize) {
        List<Pedido> pedidos = pedidoRepository.findPedidosPendentes().page(page, pageSize).list();
        pedidos.forEach(this::inicializarAssociacoes);
        return pedidos;
    }

    @Override
    public long countPedidosPendentes() {
        return pedidoRepository.findPedidosPendentes().count();
    }

    private void inicializarAssociacoes(Pedido pedido) {
        if (pedido.getItens() != null) {
            pedido.getItens().forEach(item -> {
                if (item.getDrone() != null) {
                    item.getDrone().getNome();
                }
            });
        }
        if (pedido.getPagamentos() != null) {
            pedido.getPagamentos().size();
        }
    }
}
