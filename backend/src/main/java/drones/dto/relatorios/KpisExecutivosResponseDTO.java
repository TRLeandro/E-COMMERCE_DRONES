package drones.dto.relatorios;

public record KpisExecutivosResponseDTO(
        KpiMetricDTO faturamentoAprovado,
        KpiMetricDTO pedidosPagos,
        KpiMetricDTO ticketMedio,
        KpiMetricDTO taxaCancelamento,
        long totalPedidosPeriodo,
        long pedidosCanceladosPeriodo,
        long pedidosAguardandoEnvio,
        long pedidosPagosAguardandoSeparacao,
        long pedidosEmSeparacao
) {
}
