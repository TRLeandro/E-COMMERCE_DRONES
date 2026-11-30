package drones.resources;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import drones.dto.pedidos.AsaasWebhookPayloadDTO;
import drones.exception.UnauthorizedException;
import drones.exception.ValidationException;
import drones.messaging.dto.WebhookPagamentoMessage;
import drones.messaging.publisher.MensagemPosCommitPublisher;
import jakarta.annotation.security.PermitAll;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

/**
 * Recebe webhooks de pagamento do Asaas, valida o token de acesso e enfileira imediatamente no RabbitMQ.
 */
@ApplicationScoped
@Path("/webhooks/asaas")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AsaasWebhookController {

    @ConfigProperty(name = "app.asaas.webhook-token", defaultValue = "")
    String expectedWebhookToken;

    @Inject
    MensagemPosCommitPublisher publisher;

    @POST
    @PermitAll
    public Response receberWebhook(
            @HeaderParam("asaas-access-token") String accessToken,
            AsaasWebhookPayloadDTO payload) {

        if (expectedWebhookToken == null || expectedWebhookToken.isBlank()
                || accessToken == null
                || !MessageDigest.isEqual(
                        expectedWebhookToken.getBytes(StandardCharsets.UTF_8),
                        accessToken.getBytes(StandardCharsets.UTF_8))) {
            throw new UnauthorizedException("Token de webhook inválido");
        }

        if (payload == null
                || payload.event() == null || payload.event().isBlank()
                || payload.payment() == null
                || payload.payment().id() == null || payload.payment().id().isBlank()) {
            throw new ValidationException("Payload do webhook Asaas inválido");
        }

        String eventoId = (payload.id() != null && !payload.id().isBlank())
                ? payload.id()
                : payload.event() + ":" + payload.payment().id() + ":" + payload.payment().status();

        String motivo = payload.payment().refusalReason() != null && !payload.payment().refusalReason().isBlank()
                ? payload.payment().refusalReason()
                : payload.payment().description();

        publisher.publicarWebhookPagamento(new WebhookPagamentoMessage(
                eventoId,
                payload.event(),
                payload.payment().id(),
                payload.payment().status(),
                motivo));

        return Response.ok(Map.of("received", true)).build();
    }
}
