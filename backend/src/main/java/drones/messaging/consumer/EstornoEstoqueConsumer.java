package drones.messaging.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.EstornoEstoqueMessage;
import drones.services.EstornoEstoqueServiceInterface;
import io.smallrye.reactive.messaging.annotations.Blocking;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.faulttolerance.Retry;
import org.eclipse.microprofile.reactive.messaging.Incoming;

/**
 * Consumer RabbitMQ da fila {@code estoque.estorno} com retry limitado antes de encaminhar à DLQ.
 */
@ApplicationScoped
public class EstornoEstoqueConsumer {

    @Inject
    ObjectMapper objectMapper;

    @Inject
    EstornoEstoqueServiceInterface estornoEstoqueService;

    @Incoming("estoque-estorno-in")
    @Blocking
    @Retry(maxRetries = 3, delay = 500, abortOn = IllegalArgumentException.class)
    public void consumir(String payload) {
        if (payload == null || payload.isBlank()) {
            throw new IllegalArgumentException("Payload vazio na fila estoque.estorno");
        }
        EstornoEstoqueMessage mensagem;
        try {
            mensagem = objectMapper.readValue(payload, EstornoEstoqueMessage.class);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload JSON inválido na fila estoque.estorno", e);
        }
        if (mensagem == null || mensagem.pedidoId() == null) {
            throw new IllegalArgumentException("Mensagem sem pedidoId na fila estoque.estorno");
        }
        estornoEstoqueService.processarEstorno(mensagem);
    }
}
