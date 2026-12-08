package drones.messaging.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.WebhookPagamentoMessage;
import drones.services.PagamentoOrquestracaoServiceInterface;
import io.smallrye.reactive.messaging.annotations.Blocking;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.faulttolerance.Retry;
import org.eclipse.microprofile.reactive.messaging.Incoming;

/**
 * Consumer RabbitMQ da fila {@code pagamentos.webhooks} para processar atualizações do Asaas.
 */
@ApplicationScoped
public class WebhookPagamentoConsumer {

    @Inject
    ObjectMapper objectMapper;

    @Inject
    PagamentoOrquestracaoServiceInterface pagamentoOrquestracaoService;

    @Incoming("pagamentos-webhooks-in")
    @Blocking
    @Retry(maxRetries = 3, delay = 500, abortOn = IllegalArgumentException.class)
    public void consumir(String payload) {
        if (payload == null || payload.isBlank()) {
            throw new IllegalArgumentException("Payload vazio na fila pagamentos.webhooks");
        }
        WebhookPagamentoMessage mensagem;
        try {
            mensagem = objectMapper.readValue(payload, WebhookPagamentoMessage.class);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload JSON inválido na fila pagamentos.webhooks", e);
        }
        if (mensagem == null || mensagem.asaasPaymentId() == null || mensagem.asaasPaymentId().isBlank()) {
            throw new IllegalArgumentException("Mensagem sem asaasPaymentId na fila pagamentos.webhooks");
        }
        pagamentoOrquestracaoService.processarEventoWebhook(mensagem);
    }
}
