package drones.services;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.util.List;
import java.util.UUID;

import drones.exception.ValidationException;
import drones.mapper.EmailNotificacaoMapper;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.model.pedido.Pagamento;
import drones.model.pedido.PagamentoPix;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPagamento;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.PagamentoCartaoRepository;
import drones.repository.PagamentoPixRepository;
import drones.repository.PagamentoRepository;
import drones.repository.PedidoRepository;
import drones.repository.UsuarioRepository;

@ApplicationScoped
public class PagamentoPixService implements PagamentoPixServiceInterface {

    @Inject
    PagamentoPixRepository pagamentoPixRepository;

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    PagamentoCartaoRepository pagamentoCartaoRepository;

    @Inject
    PagamentoRepository pagamentoRepository;

    @Inject
    PedidoService pedidoService;

    @Inject
    Event<EmailNotificacaoEvent> emailNotificacaoEvent;

    @ConfigProperty(name = "app.frontend.url", defaultValue = "http://localhost:4200")
    String frontendUrl;

    @Override
    @Transactional
    public PagamentoPix criar(Long pedidoId, String login) {
        PagamentoPix pagamentoPix = new PagamentoPix();
        if (pedidoId == null) {
            throw new ValidationException("Pedido é obrigatório", "pedidoId");
        }

        Pedido pedido = pedidoRepository.findById(pedidoId);
        if (pedido == null) {
            throw new ValidationException("Pedido não encontrado", "pedidoId");
        }
        
        Usuario cliente = usuarioRepository.findByLogin(login)
        .orElseThrow(() -> new ValidationException("Usuário não encontrado", "login"));

        if(!pedido.getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pedido não pertence ao usuário ou não existe", "pedidoId");
        }
        pagamentoPix.setValor(pedido.getValorTotal());
        if(pagamentoPix.getValor() == null || pagamentoPix.getValor().compareTo(pedido.getValorTotal()) != 0) {
            throw new ValidationException("Valor do pagamento deve ser igual ao valor total do pedido", "valor");
        }
        if(pedido.getStatusPedido() == StatusPedido.CANCELADO) {
            throw new ValidationException("Pedido foi cancelado e não pode ser pago", "pedidoId");
        }
        if(pedido.getStatusPedido() == StatusPedido.PAGO) {
            throw new ValidationException("Pedido já foi pago", "pedidoId");
        }

        List<Pagamento> ativos = pagamentoRepository.findAtivosByPedidoId(pedidoId);
        if (!ativos.isEmpty() || pagamentoRepository.findAprovadoByPedidoId(pedidoId) != null) {
            throw new ValidationException("Já existe um pagamento ativo ou aprovado para este pedido", "pedidoId");
        }
        pagamentoPix.setStatusPagamento(StatusPagamento.PENDENTE);
        pagamentoPix.setPedido(pedido);
        pagamentoPix.setChavePix(UUID.randomUUID().toString());
        pagamentoPix.setCriadoEm(java.time.LocalDateTime.now());
        pagamentoPix.setAtualizadoEm(java.time.LocalDateTime.now());
        pagamentoPixRepository.persist(pagamentoPix);
        return pagamentoPix;
    }

    @Override
    public PagamentoPix buscarPorId(Long id, String login) {
            Usuario cliente = usuarioRepository.findByLogin(login)
            .orElseThrow(() -> new ValidationException("Usuário não encontrado", "login"));
            PagamentoPix pagamentoPix = pagamentoPixRepository.findById(id);
            if (pagamentoPix == null || !pagamentoPix.getPedido().getUsuario().getId().equals(cliente.getId())) {
                throw new ValidationException("Pagamento não encontrado ou não pertence ao usuário", "id");
            }
        return pagamentoPixRepository.findById(id);
    }

    @Override
    public List<PagamentoPix> buscarTodos(String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        List<PagamentoPix> pagamentos = pagamentoPixRepository.listAll();
        pagamentos.removeIf(p -> !p.getPedido().getUsuario().getId().equals(cliente.getId()));
        return pagamentos;
    }

    @Override
    public List<PagamentoPix> buscarPorPedidoId(Long pedidoId, String login) {
        return buscarPorPedidoId(pedidoId, login, 0, 10);
    }

    @Override
    public List<PagamentoPix> buscarPorPedidoId(Long pedidoId, String login, int page, int pageSize) {
        validarPedidoELogin(pedidoId, login);
        return pagamentoPixRepository.findQueryByPedidoId(pedidoId).page(page, pageSize).list();
    }

    @Override
    public long countPorPedidoId(Long pedidoId, String login) {
        validarPedidoELogin(pedidoId, login);
        return pagamentoPixRepository.findQueryByPedidoId(pedidoId).count();
    }

    private void validarPedidoELogin(Long pedidoId, String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        Pedido pedido = pedidoRepository.findById(pedidoId);
        if (pedido == null || !pedido.getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pedido não encontrado ou não pertence ao usuário", "pedidoId");
        }
    }

    @Override
    @Transactional
    public void pagarPix(Long id, String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        PagamentoPix pagamentoPix = pagamentoPixRepository.findById(id);
        if (pagamentoPix == null || !pagamentoPix.getPedido().getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pagamento não encontrado ou não pertence ao usuário", "id");
        }
        if (pagamentoPix.getStatusPagamento() != StatusPagamento.PENDENTE) {
            throw new ValidationException("Pagamento ou Pedido já foi processado", "id");
        }
        if(pagamentoPix.getPedido().getStatusPedido() == StatusPedido.CANCELADO) {
            throw new ValidationException("O pedido foi cancelado e não pode ser pago", "id");
        }
        if(pagamentoPix.getValor() == null || pagamentoPix.getValor().compareTo(pagamentoPix.getPedido().getValorTotal()) != 0) {
            throw new ValidationException("Valor do pagamento deve ser igual ao valor total do pedido", "valor");
        }
        if(pagamentoPix.getPedido().getStatusPedido() == StatusPedido.PAGO) {
            throw new ValidationException("O pedido já foi pago", "id");
        }
        pagamentoPix.setStatusPagamento(StatusPagamento.APROVADO);
        pagamentoPix.getPedido().setStatusPedido(StatusPedido.PAGO);
        pagamentoPixRepository.persist(pagamentoPix);

        Pedido pedido = pagamentoPix.getPedido();
        if (pedido.getUsuario() != null
                && pedido.getUsuario().getEmail() != null
                && !pedido.getUsuario().getEmail().isBlank()) {
            emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMapper.paraPedidoConfirmado(
                            pedido,
                            "PIX",
                            frontendUrl + "/minha-conta")));
        }
    }

    @Override
    @Transactional
    public void cancelarPix(Long id, String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        PagamentoPix pagamentoPix = pagamentoPixRepository.findById(id);
        if (pagamentoPix == null || !pagamentoPix.getPedido().getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pagamento não encontrado ou não pertence ao usuário", "id");
        }
        if (pagamentoPix.getStatusPagamento() == StatusPagamento.CANCELADO) {
            throw new ValidationException("Pagamento já foi cancelado", "id");
        }
        
        pagamentoPix.setStatusPagamento(StatusPagamento.CANCELADO);
        pedidoService.cancelar(pagamentoPix.getPedido().getId(), login);
        pagamentoPixRepository.persist(pagamentoPix);
    }
}
