package drones.dto.frete;

public record OpcaoFreteResponseDTO(
        String modalidade,
        String nome,
        double valor,
        double valorOriginal,
        boolean gratis,
        int prazoDiasUteis,
        String descricao) {
}
