package drones.messaging.event;

import drones.messaging.dto.EmailNotificacaoMessage;

/**
 * Evento CDI disparado dentro da transação e publicado no RabbitMQ apenas após o commit.
 */
public record EmailNotificacaoEvent(EmailNotificacaoMessage payload) {
}
