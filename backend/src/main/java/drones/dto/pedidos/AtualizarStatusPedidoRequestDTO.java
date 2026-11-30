package drones.dto.pedidos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AtualizarStatusPedidoRequestDTO(
        @NotBlank(message = "Status do pedido é obrigatório")
        String statusPedido,
        @Size(max = 120, message = "Código de rastreio deve ter no máximo 120 caracteres")
        String codigoRastreio) {
}
