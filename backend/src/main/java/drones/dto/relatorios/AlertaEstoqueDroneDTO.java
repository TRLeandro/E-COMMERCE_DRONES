package drones.dto.relatorios;

public record AlertaEstoqueDroneDTO(
        Long droneId,
        String droneNome,
        String marcaNome,
        String modeloNome,
        int quantidadeDisponivel,
        double preco,
        String nivelAlerta
) {
}
