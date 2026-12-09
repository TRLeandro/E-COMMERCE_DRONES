package drones.services;

import java.util.Locale;

import drones.dto.pedidos.CheckoutRequestDTO;
import drones.dto.pedidos.CheckoutResponseDTO;
import drones.dto.pedidos.PedidoRequestDTO;
import drones.exception.UnauthorizedException;
import drones.exception.ValidationException;
import drones.mapper.PedidoMapper;
import drones.model.pedido.ModalidadeFrete;
import drones.model.pedido.Pagamento;
import drones.model.pedido.Pedido;
import drones.model.usuario.Usuario;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class CheckoutService implements CheckoutServiceInterface {

    @Inject
    AdminServiceInterface usuarioService;

    @Inject
    PedidoServiceInterface pedidoService;

    @Inject
    PagamentoOrquestracaoServiceInterface pagamentoOrquestracaoService;

    @Override
    @Transactional
    public CheckoutResponseDTO finalizar(CheckoutRequestDTO dados, String login) {
        if (dados == null) {
            throw new ValidationException("Dados do checkout são obrigatórios");
        }
        if (login == null || login.isBlank()) {
            throw new UnauthorizedException("Usuário não autenticado");
        }
        if (!"PIX".equals(dados.metodoPagamento()) && !"CARTAO".equals(dados.metodoPagamento())) {
            throw new ValidationException("A forma de pagamento deve ser PIX ou CARTAO", "metodoPagamento");
        }

        Usuario usuario = usuarioService.buscarPorLogin(login);
        if (usuario == null) {
            throw new ValidationException("Usuário não encontrado", "usuario");
        }

        ModalidadeFrete modalidadeFrete = resolverModalidade(dados.modalidadeFrete());

        Pedido pedido = pedidoService.criar(
                usuario,
                PedidoMapper.toEntity(new PedidoRequestDTO(dados.itens())),
                dados.enderecoId(),
                modalidadeFrete,
                dados.codigoCupom());

        Pagamento pagamento = pagamentoOrquestracaoService.criarTentativaAssincrona(pedido, dados.metodoPagamento());

        return new CheckoutResponseDTO(
                PedidoMapper.toResponseDTO(pedido),
                pagamento.getMetodo(),
                pagamento.getId(),
                pagamento.getStatusPagamento().name(),
                null,
                pagamento.getInvoiceUrl(),
                null,
                null,
                pedido.getExpiraEm());
    }

    private ModalidadeFrete resolverModalidade(String valor) {
        if (valor == null || valor.isBlank()) {
            return ModalidadeFrete.ECONOMICO;
        }
        try {
            return ModalidadeFrete.valueOf(valor.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new ValidationException("A modalidade de frete deve ser ECONOMICO ou EXPRESSO", "modalidadeFrete");
        }
    }
}
