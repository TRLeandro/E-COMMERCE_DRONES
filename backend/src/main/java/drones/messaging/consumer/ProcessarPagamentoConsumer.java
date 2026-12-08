package drones.messaging.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.ProcessarPagamentoMessage;
import drones.services.PagamentoOrquestracaoServiceInterface;
import io.smallrye.reactive.messaging.annotations.Blocking;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.faulttolerance.Retry;
import org.eclipse.microprofile.reactive.messaging.Incoming;

/**
 * Consumer RabbitMQ da fila {@code pagamentos.processamento} para criar cobranças no Asaas.
 */
@ApplicationScoped
public class ProcessarPagamentoConsumer {

    @Inject
    ObjectMapper objectMapper;

    @Inject
    PagamentoOrquestracaoServiceInterface pagamentoOrquestracaoService;

    @Incoming("pagamentos-processamento-in")
    @Blocking
    @Retry(maxRetries = 3, delay = 500, abortOn = IllegalArgumentException.class)
    public void consumir(String payload) {
        if (payload == null || payload.isBlank()) {
            throw new IllegalArgumentException("Payload vazio na fila pagamentos.processamento");
        }
        ProcessarPagamentoMessage mensagem;
        try {
            mensagem = objectMapper.readValue(payload, ProcessarPagamentoMessage.class);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload JSON inválido na fila pagamentos.processamento", e);
        }
        if (mensagem == null || mensagem.pedidoId() == null || mensagem.pagamentoId() == null) {
            throw new IllegalArgumentException("Mensagem inválida na fila pagamentos.processamento");
        }
        pagamentoOrquestracaoService.executarCriacaoCobranca(mensagem);
    }
}
