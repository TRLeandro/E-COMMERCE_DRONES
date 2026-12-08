package drones.dto.relatorios;

public record TopDroneRelatorioDTO(
        Long droneId,
        String droneNome,
        String marcaNome,
        long unidadesVendidas,
        double receitaTotal,
        double participacaoReceitaPercentual
) {
}
