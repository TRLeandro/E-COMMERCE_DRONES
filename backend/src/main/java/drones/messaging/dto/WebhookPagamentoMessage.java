package drones.messaging.dto;

/**
 * Mensagem trafegada na fila {@code pagamentos.webhooks} para processamento idempotente de eventos do Asaas.
 */
public record WebhookPagamentoMessage(
        String eventoId,
        String tipoEvento,
        String asaasPaymentId,
        String statusAsaas,
        String motivo) {
}
