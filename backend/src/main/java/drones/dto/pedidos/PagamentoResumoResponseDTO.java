package drones.dto.pedidos;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record PagamentoResumoResponseDTO(
        Long id,
        String metodo,
        double valor,
        String statusPagamento,
        String invoiceUrl,
        String pixQrCodeBase64,
        String pixCopiaECola,
        LocalDateTime pixExpiracao,
        String motivoRecusa,
        LocalDateTime criadoEm,
        LocalDateTime pagoEm) {
}
