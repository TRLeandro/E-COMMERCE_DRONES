package drones.dto.relatorios;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record FiltroRelatorioResponseDTO(
        String periodo,
        String periodoRotulo,
        LocalDate dataInicio,
        LocalDate dataFim,
        LocalDate periodoAnteriorInicio,
        LocalDate periodoAnteriorFim,
        int limiteEstoqueBaixo,
        int topLimit,
        LocalDateTime geradoEm
) {
}
