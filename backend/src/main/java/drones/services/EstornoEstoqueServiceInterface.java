package drones.services;

import drones.messaging.dto.EstornoEstoqueMessage;

/**
 * Contrato para devolução idempotente de unidades ao estoque a partir de eventos de cancelamento ou expiração.
 */
public interface EstornoEstoqueServiceInterface {

    boolean processarEstorno(EstornoEstoqueMessage mensagem);
}
