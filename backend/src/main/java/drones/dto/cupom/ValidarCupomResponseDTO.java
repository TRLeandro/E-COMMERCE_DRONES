package drones.dto.cupom;

import java.math.BigDecimal;

public record ValidarCupomResponseDTO(
        boolean valido,
        String codigo,
        String tipoDesconto,
        BigDecimal valorDescontoConfigurado,
        double subtotalItens,
        double valorFreteOriginal,
        double valorFreteFinal,
        double valorDesconto,
        double valorTotal,
        String modalidadeFrete,
        Integer prazoEntregaDias,
        String mensagem) {
}
