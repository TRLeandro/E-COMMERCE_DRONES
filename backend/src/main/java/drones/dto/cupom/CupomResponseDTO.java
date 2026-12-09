package drones.dto.cupom;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record CupomResponseDTO(
        Long id,
        String codigo,
        String descricao,
        String tipoDesconto,
        BigDecimal valorDesconto,
        BigDecimal valorMinimoPedido,
        BigDecimal descontoMaximo,
        LocalDateTime dataInicio,
        LocalDateTime dataFim,
        Integer limiteUsosTotal,
        int usosAtuais,
        Integer limiteUsosPorCliente,
        boolean ativo,
        String situacao) {
}
