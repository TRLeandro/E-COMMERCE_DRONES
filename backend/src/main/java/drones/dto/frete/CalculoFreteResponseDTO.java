package drones.dto.frete;

import java.util.List;

public record CalculoFreteResponseDTO(
        String cepDestino,
        String ufDestino,
        String regiaoDestino,
        double pesoTotalGramas,
        double subtotalItens,
        double valorMinimoFreteGratis,
        List<OpcaoFreteResponseDTO> opcoes) {
}
