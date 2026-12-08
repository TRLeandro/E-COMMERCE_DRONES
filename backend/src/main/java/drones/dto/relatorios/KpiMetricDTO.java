package drones.dto.relatorios;

public record KpiMetricDTO(
        double valorAtual,
        Double valorAnterior,
        Double variacaoPercentual
) {
}
