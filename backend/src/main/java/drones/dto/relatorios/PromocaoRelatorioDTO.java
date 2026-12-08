package drones.dto.relatorios;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PromocaoRelatorioDTO(
        Long promocaoId,
        String nome,
        BigDecimal percentualDesconto,
        LocalDateTime dataInicio,
        LocalDateTime dataFim,
        String situacao,
        long dronesVinculados
) {
}
