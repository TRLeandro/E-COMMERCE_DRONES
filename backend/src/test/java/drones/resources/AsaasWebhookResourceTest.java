package drones.resources;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.WebhookPagamentoMessage;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySink;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class AsaasWebhookResourceTest {

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    ObjectMapper objectMapper;

    @BeforeEach
    void limparSink() {
        connector.sink("pagamentos-webhooks-out").clear();
    }

    @Test
    void deveRejeitarWebhookSemTokenOuComTokenInvalido() {
        String body = """
                {"id":"evt_1","event":"PAYMENT_RECEIVED","payment":{"id":"pay_1","status":"RECEIVED"}}
                """;

        given()
                .contentType(ContentType.JSON)
                .body(body)
                .when()
                .post("/webhooks/asaas")
                .then()
                .statusCode(401);

        given()
                .contentType(ContentType.JSON)
                .header("asaas-access-token", "token-incorreto")
                .body(body)
                .when()
                .post("/webhooks/asaas")
                .then()
                .statusCode(401);

        assertEquals(0, connector.sink("pagamentos-webhooks-out").received().size());
    }

    @Test
    void deveRejeitarPayloadInvalidoCom422() {
        given()
                .contentType(ContentType.JSON)
                .header("asaas-access-token", "dev-asaas-webhook-token")
                .body("{\"event\":\"PAYMENT_RECEIVED\"}")
                .when()
                .post("/webhooks/asaas")
                .then()
                .statusCode(422);
    }

    @Test
    void deveEnfileirarWebhookValidoEResponder200() throws Exception {
        String body = """
                {"id":"evt_valid_99","event":"PAYMENT_CONFIRMED","payment":{"id":"pay_99","status":"CONFIRMED"}}
                """;

        given()
                .contentType(ContentType.JSON)
                .header("asaas-access-token", "dev-asaas-webhook-token")
                .body(body)
                .when()
                .post("/webhooks/asaas")
                .then()
                .statusCode(200)
                .body("received", is(true));

        InMemorySink<String> sink = connector.sink("pagamentos-webhooks-out");
        List<?> recebidas = sink.received();
        assertEquals(1, recebidas.size());

        WebhookPagamentoMessage msg = objectMapper.readValue(
                sink.received().get(0).getPayload(), WebhookPagamentoMessage.class);
        assertEquals("evt_valid_99", msg.eventoId());
        assertEquals("pay_99", msg.asaasPaymentId());
    }
}
