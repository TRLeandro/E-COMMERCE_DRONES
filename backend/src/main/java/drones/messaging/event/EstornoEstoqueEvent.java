package drones.messaging.event;

import drones.messaging.dto.EstornoEstoqueMessage;

/**
 * Evento CDI disparado dentro da transação e publicado no RabbitMQ apenas após o commit.
 */
public record EstornoEstoqueEvent(EstornoEstoqueMessage payload) {
}
