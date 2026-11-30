package drones.dto.pedidos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record RetentarPagamentoRequestDTO(
        @NotBlank(message = "A forma de pagamento é obrigatória")
        @Pattern(regexp = "PIX|CARTAO", message = "A forma de pagamento deve ser PIX ou CARTAO")
        String metodoPagamento) {
}
