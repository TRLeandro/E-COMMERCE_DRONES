package drones.dto.relatorios;

public record VendaEstadoRelatorioDTO(
        String estado,
        long quantidadePedidos,
        double receitaTotal,
        double ticketMedio,
        double participacaoPercentual
) {
}
