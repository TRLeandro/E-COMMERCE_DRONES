package drones.dto.relatorios;

public record FaturamentoMarcaRelatorioDTO(
        Long marcaId,
        String marcaNome,
        long quantidadePedidos,
        long unidadesVendidas,
        double receitaTotal,
        double participacaoPercentual
) {
}
