package drones.dto.cupom;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import drones.model.cupom.TipoDescontoCupom;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record CupomRequestDTO(
        @NotBlank(message = "O código do cupom é obrigatório")
        @Size(min = 3, max = 40, message = "O código deve ter entre 3 e 40 caracteres")
        @Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "O código deve conter apenas letras, números, hífen ou sublinhado")
        String codigo,

        @Size(max = 255, message = "A descrição deve ter no máximo 255 caracteres")
        String descricao,

        @NotNull(message = "O tipo de desconto é obrigatório")
        TipoDescontoCupom tipoDesconto,

        @PositiveOrZero(message = "O valor do desconto não pode ser negativo")
        BigDecimal valorDesconto,

        @PositiveOrZero(message = "O valor mínimo do pedido não pode ser negativo")
        BigDecimal valorMinimoPedido,

        BigDecimal descontoMaximo,

        @NotNull(message = "A data de início é obrigatória")
        LocalDateTime dataInicio,

        @NotNull(message = "A data de fim é obrigatória")
        LocalDateTime dataFim,

        Integer limiteUsosTotal,

        Integer limiteUsosPorCliente,

        Boolean ativo) {
}
