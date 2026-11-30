package drones.messaging.event;

import drones.messaging.dto.ProcessarPagamentoMessage;

/**
 * Evento CDI disparado na criação/retentativa de cobrança e publicado após commit.
 */
public record ProcessarPagamentoEvent(ProcessarPagamentoMessage payload) {
}
