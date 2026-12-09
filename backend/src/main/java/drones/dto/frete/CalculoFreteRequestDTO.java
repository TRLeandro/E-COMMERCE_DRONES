package drones.dto.frete;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;

public record CalculoFreteRequestDTO(
        @NotBlank(message = "O CEP de destino é obrigatório")
        @Pattern(regexp = "^\\d{5}-?\\d{3}$", message = "CEP deve estar no formato 00000-000 ou 00000000")
        String cepDestino,

        @NotEmpty(message = "Informe ao menos um item para calcular o frete")
        @Valid
        List<ItemFreteRequestDTO> itens) {
}
