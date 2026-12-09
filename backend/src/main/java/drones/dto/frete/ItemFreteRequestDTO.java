package drones.dto.frete;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record ItemFreteRequestDTO(
        @NotNull(message = "O id do drone é obrigatório")
        @Positive(message = "O id do drone deve ser positivo")
        Long droneId,

        @Min(value = 1, message = "A quantidade deve ser maior que zero")
        int quantidade) {
}
