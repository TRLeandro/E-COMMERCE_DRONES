package drones.dto.pedidos;

import java.time.LocalDateTime;

public record CheckoutResponseDTO(
        PedidoResponseDTO pedido,
        String metodoPagamento,
        Long pagamentoId,
        String statusPagamento,
        String codigoPixDemonstracao,
        String invoiceUrl,
        String pixQrCodeBase64,
        String pixCopiaECola,
        LocalDateTime expiraEm) {
}
