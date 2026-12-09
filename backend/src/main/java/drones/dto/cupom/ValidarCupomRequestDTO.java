package drones.dto.cupom;

import java.util.List;

import drones.dto.pedidos.ItemPedidoRequestDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ValidarCupomRequestDTO(
        @NotBlank(message = "Informe o código do cupom")
        @Size(max = 40, message = "Código de cupom inválido")
        String codigo,

        @NotEmpty(message = "O pedido deve conter ao menos um item")
        @Valid
        List<ItemPedidoRequestDTO> itens,

        Long enderecoId,

        String cepDestino,

        @Pattern(regexp = "ECONOMICO|EXPRESSO", message = "A modalidade de frete deve ser ECONOMICO ou EXPRESSO")
        String modalidadeFrete) {
}
