package drones.services;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.util.List;

import drones.exception.ValidationException;
import drones.mapper.EmailNotificacaoMapper;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.model.pedido.Pagamento;
import drones.model.pedido.PagamentoCartao;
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
public class PagamentoCartaoService implements PagamentoCartaoServiceInterface {

    @Inject
    PagamentoCartaoRepository pagamentoCartaoRepository;

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    PagamentoPixRepository pagamentoPixRepository;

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
    public PagamentoCartao criar(Long pedidoId, String login) {
        
        if (pedidoId == null) {
            throw new ValidationException("Pedido é obrigatório", "pedidoId");
        }

        Pedido pedido = pedidoRepository.findById(pedidoId);
        if (pedido == null) {
            throw new ValidationException("Pedido não encontrado", "pedidoId");
        }

        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));

        if (!pedido.getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pedido não pertence ao usuário ou não existe", "pedidoId");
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
        PagamentoCartao pagamentoCartao = new PagamentoCartao();
        pagamentoCartao.setValor(pedido.getValorTotal());
        pagamentoCartao.setPedido(pedido);
        pagamentoCartao.setStatusPagamento(StatusPagamento.PENDENTE);
        pagamentoCartao.setCriadoEm(java.time.LocalDateTime.now());
        pagamentoCartao.setAtualizadoEm(java.time.LocalDateTime.now());
        pagamentoCartaoRepository.persist(pagamentoCartao);
        return pagamentoCartao;
    }

    @Override
    @Transactional
    public void pagarCartao(Long id, String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        PagamentoCartao pagamentoCartao = pagamentoCartaoRepository.findById(id);
        if (pagamentoCartao == null || !pagamentoCartao.getPedido().getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pagamento não encontrado ou não pertence ao usuário", "id");
        }
        if (pagamentoCartao.getStatusPagamento() != StatusPagamento.PENDENTE) {
            throw new ValidationException("Pagamento já foi processado", "id");
        }
        if(pagamentoCartao.getPedido().getStatusPedido() == StatusPedido.CANCELADO) {
            throw new ValidationException("O pedido foi cancelado e não pode ser pago", "id");
        }
        if(pagamentoCartao.getValor() == null || pagamentoCartao.getValor().compareTo(pagamentoCartao.getPedido().getValorTotal()) != 0) {
            throw new ValidationException("Valor do pagamento deve ser igual ao valor total do pedido", "valor");
        }
        if(pagamentoCartao.getPedido().getStatusPedido() == StatusPedido.PAGO) {
            throw new ValidationException("O pedido já foi pago", "id");
        }
        pagamentoCartao.getPedido().setStatusPedido(StatusPedido.PAGO);
        pagamentoCartao.setStatusPagamento(StatusPagamento.APROVADO);
        pagamentoCartaoRepository.persist(pagamentoCartao);

        Pedido pedido = pagamentoCartao.getPedido();
        if (pedido.getUsuario() != null
                && pedido.getUsuario().getEmail() != null
                && !pedido.getUsuario().getEmail().isBlank()) {
            emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMapper.paraPedidoConfirmado(
                            pedido,
                            "Cartão de Crédito",
                            frontendUrl + "/minha-conta")));
        }
    }

    @Override
    @Transactional
    public void cancelarCartao(Long id, String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        PagamentoCartao pagamentoCartao = pagamentoCartaoRepository.findById(id);
        if (pagamentoCartao == null || !pagamentoCartao.getPedido().getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pagamento não encontrado ou não pertence ao usuário", "id");
        }
        if (pagamentoCartao.getStatusPagamento() == StatusPagamento.CANCELADO) {
            throw new ValidationException("Pagamento já foi cancelado", "id");
        }
        pedidoService.cancelar(pagamentoCartao.getPedido().getId(), login);
        //pagamentoCartao.getPedido().setStatusPedido(StatusPedido.CANCELADO);
        pagamentoCartao.setStatusPagamento(StatusPagamento.CANCELADO);
        pagamentoCartaoRepository.persist(pagamentoCartao);
    }

    @Override
    public PagamentoCartao buscarPorId(Long id, String login) {
         Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
         PagamentoCartao pagamentoCartao = pagamentoCartaoRepository.findById(id);
         if (pagamentoCartao == null || !pagamentoCartao.getPedido().getUsuario().getId().equals(cliente.getId())) {
             throw new ValidationException("Pagamento não encontrado ou não pertence ao usuário", "id");
         }
        return pagamentoCartaoRepository.findById(id);
    }

    @Override
    public List<PagamentoCartao> buscarTodos(String login) {
         Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
         List<PagamentoCartao> pagamentos = pagamentoCartaoRepository.listAll();
         pagamentos.removeIf(p -> !p.getPedido().getUsuario().getId().equals(cliente.getId()));
         return pagamentos;
    }


    @Override
    public List<PagamentoCartao> buscarPorPedidoId(Long pedidoId, String login) {
        return buscarPorPedidoId(pedidoId, login, 0, 10);
    }

    @Override
    public List<PagamentoCartao> buscarPorPedidoId(Long pedidoId, String login, int page, int pageSize) {
        validarPedidoELogin(pedidoId, login);
        return pagamentoCartaoRepository.findQueryByPedidoId(pedidoId).page(page, pageSize).list();
    }

    @Override
    public long countPorPedidoId(Long pedidoId, String login) {
        validarPedidoELogin(pedidoId, login);
        return pagamentoCartaoRepository.findQueryByPedidoId(pedidoId).count();
    }

    private void validarPedidoELogin(Long pedidoId, String login) {
        Usuario cliente = usuarioRepository.findByLogin(login).orElseThrow(() -> new ValidationException("Cliente não encontrado", "login"));
        Pedido pedido = pedidoRepository.findById(pedidoId);
        if (pedido == null || !pedido.getUsuario().getId().equals(cliente.getId())) {
            throw new ValidationException("Pedido não encontrado ou não pertence ao usuário", "pedidoId");
        }
    }
}
