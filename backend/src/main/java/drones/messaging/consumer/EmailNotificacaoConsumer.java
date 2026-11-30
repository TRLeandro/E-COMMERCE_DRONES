package drones.messaging.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.services.EmailService;
import io.smallrye.reactive.messaging.annotations.Blocking;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.faulttolerance.Retry;
import org.eclipse.microprofile.reactive.messaging.Incoming;

/**
 * Consumer RabbitMQ da fila {@code notificacoes.email} com retry limitado antes de encaminhar à DLQ.
 */
@ApplicationScoped
public class EmailNotificacaoConsumer {

    @Inject
    ObjectMapper objectMapper;

    @Inject
    EmailService emailService;

    @Incoming("notificacoes-email-in")
    @Blocking
    @Retry(maxRetries = 3, delay = 500, abortOn = IllegalArgumentException.class)
    public void consumir(String payload) {
        if (payload == null || payload.isBlank()) {
            throw new IllegalArgumentException("Payload vazio na fila notificacoes.email");
        }
        EmailNotificacaoMessage mensagem;
        try {
            mensagem = objectMapper.readValue(payload, EmailNotificacaoMessage.class);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload JSON inválido na fila notificacoes.email", e);
        }
        if (mensagem == null || mensagem.tipo() == null
                || mensagem.destinatario() == null || mensagem.destinatario().isBlank()) {
            throw new IllegalArgumentException("Mensagem inválida na fila notificacoes.email: tipo e destinatário obrigatórios");
        }
        emailService.processarNotificacaoIdempotente(mensagem);
    }
}
