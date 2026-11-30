package drones.messaging.dto;

import java.util.UUID;

/**
 * Mensagem trafegada na fila {@code pagamentos.processamento} para criação assíncrona da cobrança no Asaas.
 */
public record ProcessarPagamentoMessage(
        String eventoId,
        Long pedidoId,
        Long pagamentoId,
        String metodoPagamento) {

    public static ProcessarPagamentoMessage criar(Long pedidoId, Long pagamentoId, String metodoPagamento) {
        return new ProcessarPagamentoMessage(UUID.randomUUID().toString(), pedidoId, pagamentoId, metodoPagamento);
    }
}
