package drones.services;

import java.util.List;

import drones.dto.frete.CalculoFreteRequestDTO;
import drones.dto.frete.CalculoFreteResponseDTO;
import drones.dto.frete.OpcaoFreteResponseDTO;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.ModalidadeFrete;

public interface FreteServiceInterface {

    CalculoFreteResponseDTO calcular(CalculoFreteRequestDTO requisicao);

    CalculoFreteResponseDTO calcularParaItens(String cepDestino, List<ItemPedido> itensComPreco, double subtotalItens);

    OpcaoFreteResponseDTO selecionarModalidade(
            CalculoFreteResponseDTO calculo,
            ModalidadeFrete modalidade);
}
