package drones.messaging.dto;

import java.util.UUID;

/**
 * Mensagem trafegada na fila {@code estoque.estorno} para devolução idempotente de unidades ao estoque.
 */
public record EstornoEstoqueMessage(
        String eventoId,
        Long pedidoId,
        String motivo) {

    public static EstornoEstoqueMessage criar(Long pedidoId, String motivo) {
        return new EstornoEstoqueMessage(UUID.randomUUID().toString(), pedidoId, motivo);
    }
}
