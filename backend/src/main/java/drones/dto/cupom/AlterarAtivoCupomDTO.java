package drones.dto.cupom;

import jakarta.validation.constraints.NotNull;

public record AlterarAtivoCupomDTO(
        @NotNull(message = "O campo ativo é obrigatório")
        Boolean ativo) {
}
