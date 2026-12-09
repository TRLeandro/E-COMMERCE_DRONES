package drones.services;

import java.util.List;

import drones.dto.cupom.ValidarCupomRequestDTO;
import drones.dto.cupom.ValidarCupomResponseDTO;
import drones.dto.frete.CalculoFreteResponseDTO;
import drones.model.cupom.Cupom;
import drones.model.pedido.ModalidadeFrete;
import drones.model.pedido.Pedido;
import drones.model.usuario.Usuario;

public interface CupomServiceInterface {

    record ResultadoAplicacaoCupom(
            Cupom cupom,
            double valorDesconto,
            double valorFreteFinal,
            String mensagem) {
    }

    Cupom criar(Cupom cupom);

    Cupom atualizar(Long id, Cupom dados);

    Cupom buscarPorId(Long id);

    List<Cupom> buscarTodos(int page, int pageSize, String termo);

    long count(String termo);

    Cupom alternarAtivo(Long id, boolean ativo);

    void deletar(Long id);

    ValidarCupomResponseDTO validarPrevia(ValidarCupomRequestDTO requisicao, String login);

    ResultadoAplicacaoCupom validarECalcularParaPedido(
            String codigo,
            Usuario usuario,
            double subtotalItens,
            CalculoFreteResponseDTO calculoFrete,
            ModalidadeFrete modalidade,
            boolean bloquearComForUpdate);

    void registrarUsoNoPedido(
            Cupom cupom,
            Usuario usuario,
            Pedido pedido,
            double valorDescontoAplicado);

    void estornarUsoPorPedido(Long pedidoId);
}
