package drones.messaging.dto;

/**
 * Snapshot de item de pedido usado na renderização de e-mails transacionais.
 */
public record ItemEmailDTO(
        String nomeDrone,
        int quantidade,
        double precoUnitario,
        double subtotal) {
}
