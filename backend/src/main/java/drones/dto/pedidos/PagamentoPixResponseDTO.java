package drones.dto.pedidos;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record PagamentoPixResponseDTO(
        Long id,
        Long pedidoId,
        double valor,
        String statusPagamento,
        String chavePix,
        String invoiceUrl,
        String pixQrCodeBase64,
        String pixCopiaECola,
        LocalDateTime pixExpiracao,
        String motivoRecusa) {
}
