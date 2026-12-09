package drones.dto.pedidos;

import java.time.LocalDateTime;
import java.util.List;

public record PedidoResponseDTO(
        Long id,
        LocalDateTime dataPedido,
        double subtotalItens,
        double valorDesconto,
        String cupomCodigo,
        String modalidadeFrete,
        double valorFrete,
        Integer prazoEntregaDias,
        double valorTotal,
        String statusPedido,
        Long usuarioId,
        List<ItemPedidoResponseDTO> itens,
        String rua,
        String bairro,
        String cidade,
        String estado,
        String cep,
        LocalDateTime expiraEm,
        String codigoRastreio,
        LocalDateTime enviadoEm,
        LocalDateTime entregueEm,
        PagamentoResumoResponseDTO ultimoPagamento,
        List<PagamentoResumoResponseDTO> pagamentos) {
}
