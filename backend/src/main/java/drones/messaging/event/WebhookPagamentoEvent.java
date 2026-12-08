package drones.messaging.event;

import drones.messaging.dto.WebhookPagamentoMessage;

/**
 * Evento CDI opcional para encapsular payload de webhook.
 */
public record WebhookPagamentoEvent(WebhookPagamentoMessage payload) {
}
