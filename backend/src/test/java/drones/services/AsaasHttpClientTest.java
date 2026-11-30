package drones.services;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import drones.services.AsaasPaymentGateway.AsaasClienteRequest;
import drones.services.AsaasPaymentGateway.AsaasCobrancaRequest;
import drones.services.AsaasPaymentGateway.AsaasCobrancaResult;
import drones.services.AsaasPaymentGateway.AsaasRejectionException;
import drones.services.AsaasPaymentGateway.AsaasStatusResult;

class AsaasHttpClientTest {

    private HttpServer server;
    private AsaasHttpClient client;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final AtomicReference<String> lastAccessToken = new AtomicReference<>();
    private final AtomicReference<String> lastCustomerBody = new AtomicReference<>();
    private final AtomicBoolean clienteJaExiste = new AtomicBoolean(false);
    private final AtomicBoolean simularRejeicao400 = new AtomicBoolean(false);
    private final AtomicBoolean simularErro500 = new AtomicBoolean(false);
    private final AtomicBoolean refundChamado = new AtomicBoolean(false);

    @BeforeEach
    void iniciarServidor() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);

        server.createContext("/v3/customers", exchange -> {
            lastAccessToken.set(exchange.getRequestHeaders().getFirst("access_token"));
            if ("GET".equals(exchange.getRequestMethod())) {
                if (clienteJaExiste.get()) {
                    responderJson(exchange, 200, "{\"data\":[{\"id\":\"cus_existente_123\"}]}");
                } else {
                    responderJson(exchange, 200, "{\"data\":[]}");
                }
                return;
            }
            lastCustomerBody.set(readBody(exchange));
            responderJson(exchange, 200, "{\"id\":\"cus_novo_456\"}");
        });

        server.createContext("/v3/payments", exchange -> {
            lastAccessToken.set(exchange.getRequestHeaders().getFirst("access_token"));
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();

            if (simularErro500.get()) {
                responderJson(exchange, 500, "{\"message\":\"Erro interno\"}");
                return;
            }
            if (simularRejeicao400.get()) {
                responderJson(exchange, 400, "{\"errors\":[{\"description\":\"Valor inválido para cobrança\"}]}");
                return;
            }

            if ("POST".equals(method) && "/v3/payments".equals(path)) {
                String body = readBody(exchange);
                String id = body.contains("\"PIX\"") ? "pay_pix_001" : "pay_card_002";
                responderJson(exchange, 200, """
                        {"id":"%s","status":"PENDING","invoiceUrl":"https://sandbox.asaas.com/i/%s"}
                        """.formatted(id, id));
                return;
            }

            if ("GET".equals(method) && path.endsWith("/pixQrCode")) {
                responderJson(exchange, 200, """
                        {"encodedImage":"BASE64_QR","payload":"000201PIXCODE","expirationDate":"2026-12-01 23:59:59"}
                        """);
                return;
            }

            if ("GET".equals(method) && "/v3/payments/pay_pix_001".equals(path)) {
                responderJson(exchange, 200, """
                        {"id":"pay_pix_001","status":"RECEIVED","invoiceUrl":"https://sandbox.asaas.com/i/pay_pix_001"}
                        """);
                return;
            }

            if ("DELETE".equals(method) && path.endsWith("/pay_ausente")) {
                responderJson(exchange, 404, "{\"errors\":[{\"description\":\"Não encontrado\"}]}");
                return;
            }

            if ("DELETE".equals(method)) {
                responderJson(exchange, 200, "{\"deleted\":true}");
                return;
            }

            if ("POST".equals(method) && path.endsWith("/refund")) {
                refundChamado.set(true);
                responderJson(exchange, 200, "{\"id\":\"pay_card_002\",\"status\":\"REFUNDED\"}");
                return;
            }

            responderJson(exchange, 404, "{}");
        });

        server.start();
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/v3";
        client = new AsaasHttpClient(HttpClient.newHttpClient(), objectMapper, baseUrl, "test-api-key-123");
    }

    @AfterEach
    void encerrarServidor() {
        server.stop(0);
    }

    @Test
    void deveBuscarOuCriarClienteComCpfLimpoEHeaderAccessToken() {
        clienteJaExiste.set(true);
        String existente = client.criarOuObterCliente(
                new AsaasClienteRequest("Ana", "123.456.789-00", "ana@test.com", "(63) 99999-1111", "u:1"));
        assertEquals("cus_existente_123", existente);
        assertEquals("test-api-key-123", lastAccessToken.get());

        clienteJaExiste.set(false);
        String novo = client.criarOuObterCliente(
                new AsaasClienteRequest("Ana", "123.456.789-00", "ana@test.com", "(63) 99999-1111", "u:1"));
        assertEquals("cus_novo_456", novo);
        assertTrue(lastCustomerBody.get().contains("\"cpfCnpj\":\"12345678900\""));
    }

    @Test
    void deveCriarCobrancaPixComQrCodeECartaoComInvoiceUrl() {
        AsaasCobrancaResult pix = client.criarCobranca(new AsaasCobrancaRequest(
                "cus_1", "PIX", 6499.00, LocalDate.now().plusDays(1), "Pedido #1", "ref:1"));
        assertEquals("pay_pix_001", pix.asaasPaymentId());
        assertEquals("BASE64_QR", pix.pixQrCodeBase64());
        assertEquals("000201PIXCODE", pix.pixCopiaECola());
        assertNotNull(pix.pixExpiracao());

        AsaasCobrancaResult cartao = client.criarCobranca(new AsaasCobrancaRequest(
                "cus_1", "CREDIT_CARD", 6499.00, LocalDate.now().plusDays(1), "Pedido #1", "ref:1"));
        assertEquals("pay_card_002", cartao.asaasPaymentId());
        assertEquals("https://sandbox.asaas.com/i/pay_card_002", cartao.invoiceUrl());
        assertNull(cartao.pixQrCodeBase64());
    }

    @Test
    void deveConsultarCancelarEEstornarCobranca() {
        AsaasStatusResult status = client.consultarCobranca("pay_pix_001");
        assertEquals("RECEIVED", status.status());

        client.cancelarCobranca("pay_ausente");
        client.estornarCobranca("pay_card_002", 6499.00, "Cancelamento");
        assertTrue(refundChamado.get());
    }

    @Test
    void deveLancarAsaasRejectionExceptionEm400EIllegalStateEm500() {
        simularRejeicao400.set(true);
        AsaasRejectionException rej = assertThrows(AsaasRejectionException.class, () -> client.criarCobranca(
                new AsaasCobrancaRequest("cus_1", "PIX", 10.0, LocalDate.now().plusDays(1), "D", "R")));
        assertTrue(rej.getMessage().contains("Valor inválido"));

        simularRejeicao400.set(false);
        simularErro500.set(true);
        assertThrows(IllegalStateException.class, () -> client.consultarCobranca("pay_pix_001"));
    }

    private static void responderJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String readBody(HttpExchange exchange) throws IOException {
        return new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
    }
}
