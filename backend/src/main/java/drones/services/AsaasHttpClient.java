package drones.services;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

/**
 * Cliente HTTP para comunicação com a API REST v3 do Asaas (Sandbox ou Produção).
 */
@ApplicationScoped
public class AsaasHttpClient implements AsaasPaymentGateway {

    private static final DateTimeFormatter ASAAS_DATETIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final DateTimeFormatter ASAAS_DATE_FORMAT = DateTimeFormatter.ISO_LOCAL_DATE;

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String apiKey;

    @Inject
    public AsaasHttpClient(
            ObjectMapper objectMapper,
            @ConfigProperty(name = "app.asaas.base-url") String baseUrl,
            @ConfigProperty(name = "app.asaas.api-key") Optional<String> apiKey) {
        this(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
                objectMapper,
                baseUrl,
                apiKey.orElse(""));
    }

    AsaasHttpClient(
            HttpClient httpClient,
            ObjectMapper objectMapper,
            String baseUrl,
            String apiKey) {
        this.httpClient = httpClient;
        this.objectMapper = objectMapper;
        this.baseUrl = trimTrailingSlash(baseUrl);
        this.apiKey = apiKey;
    }

    @Override
    public String criarOuObterCliente(AsaasClienteRequest cliente) {
        validarConfiguracao();
        if (cliente == null) {
            throw new IllegalArgumentException("Dados do cliente Asaas são obrigatórios");
        }

        String cpfLimpo = limparDigitos(cliente.cpf());
        if (!cpfLimpo.isBlank()) {
            HttpResponse<String> busca = enviar("GET",
                    "/customers?cpfCnpj=" + URLEncoder.encode(cpfLimpo, StandardCharsets.UTF_8),
                    null);
            JsonNode root = lerJson(busca);
            JsonNode data = root.path("data");
            if (data.isArray() && !data.isEmpty()) {
                String existente = textoOuNulo(data.get(0).path("id").asText(null));
                if (existente != null) {
                    return existente;
                }
            }
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", cliente.nome());
        if (!cpfLimpo.isBlank()) {
            body.put("cpfCnpj", cpfLimpo);
        }
        if (cliente.email() != null && !cliente.email().isBlank()) {
            body.put("email", cliente.email());
        }
        String telefoneLimpo = limparDigitos(cliente.telefone());
        if (!telefoneLimpo.isBlank()) {
            body.put("mobilePhone", telefoneLimpo);
        }
        if (cliente.referenciaExterna() != null && !cliente.referenciaExterna().isBlank()) {
            body.put("externalReference", cliente.referenciaExterna());
        }

        HttpResponse<String> resposta = enviar("POST", "/customers", serializar(body));
        JsonNode root = lerJson(resposta);
        String customerId = textoOuNulo(root.path("id").asText(null));
        if (customerId == null) {
            throw new IllegalStateException("Resposta do Asaas ao criar cliente não retornou id");
        }
        return customerId;
    }

    @Override
    public AsaasCobrancaResult criarCobranca(AsaasCobrancaRequest cobranca) {
        validarConfiguracao();
        if (cobranca == null) {
            throw new IllegalArgumentException("Dados da cobrança Asaas são obrigatórios");
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("customer", cobranca.customerId());
        body.put("billingType", cobranca.billingType());
        body.put("value", BigDecimal.valueOf(cobranca.valor()).setScale(2, RoundingMode.HALF_UP));
        body.put("dueDate", cobranca.vencimento().format(ASAAS_DATE_FORMAT));
        if (cobranca.descricao() != null && !cobranca.descricao().isBlank()) {
            body.put("description", cobranca.descricao());
        }
        if (cobranca.referenciaExterna() != null && !cobranca.referenciaExterna().isBlank()) {
            body.put("externalReference", cobranca.referenciaExterna());
        }

        HttpResponse<String> resposta = enviar("POST", "/payments", serializar(body));
        JsonNode root = lerJson(resposta);
        String paymentId = textoOuNulo(root.path("id").asText(null));
        if (paymentId == null) {
            throw new IllegalStateException("Resposta do Asaas ao criar cobrança não retornou id");
        }
        String status = root.path("status").asText("PENDING");
        String invoiceUrl = textoOuNulo(root.path("invoiceUrl").asText(null));

        String qrBase64 = null;
        String copiaECola = null;
        LocalDateTime pixExpiracao = null;

        if ("PIX".equalsIgnoreCase(cobranca.billingType())) {
            HttpResponse<String> qrResp = enviar("GET", "/payments/" + paymentId + "/pixQrCode", null);
            JsonNode qrNode = lerJson(qrResp);
            qrBase64 = textoOuNulo(qrNode.path("encodedImage").asText(null));
            copiaECola = textoOuNulo(qrNode.path("payload").asText(null));
            pixExpiracao = parseDataHoraTolerante(textoOuNulo(qrNode.path("expirationDate").asText(null)));
        }

        return new AsaasCobrancaResult(paymentId, status, invoiceUrl, qrBase64, copiaECola, pixExpiracao);
    }

    @Override
    public AsaasStatusResult consultarCobranca(String asaasPaymentId) {
        validarConfiguracao();
        if (asaasPaymentId == null || asaasPaymentId.isBlank()) {
            throw new IllegalArgumentException("asaasPaymentId é obrigatório");
        }
        HttpResponse<String> resposta = enviar("GET", "/payments/" + asaasPaymentId, null);
        JsonNode root = lerJson(resposta);
        return new AsaasStatusResult(
                textoOuNulo(root.path("id").asText(asaasPaymentId)),
                root.path("status").asText("PENDING"),
                textoOuNulo(root.path("invoiceUrl").asText(null)));
    }

    @Override
    public void cancelarCobranca(String asaasPaymentId) {
        validarConfiguracao();
        if (asaasPaymentId == null || asaasPaymentId.isBlank()) {
            return;
        }
        HttpResponse<String> resposta = enviarPermitindo404("DELETE", "/payments/" + asaasPaymentId, null);
        if (resposta.statusCode() == 404) {
            return;
        }
        verificarErro(resposta);
    }

    @Override
    public void estornarCobranca(String asaasPaymentId, Double valor, String descricao) {
        validarConfiguracao();
        if (asaasPaymentId == null || asaasPaymentId.isBlank()) {
            throw new IllegalArgumentException("asaasPaymentId é obrigatório para estorno");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        if (valor != null) {
            body.put("value", BigDecimal.valueOf(valor).setScale(2, RoundingMode.HALF_UP));
        }
        if (descricao != null && !descricao.isBlank()) {
            body.put("description", descricao);
        }
        HttpResponse<String> resposta = enviar("POST", "/payments/" + asaasPaymentId + "/refund", serializar(body));
        lerJson(resposta);
    }

    private void validarConfiguracao() {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Chave de API do Asaas (ASAAS_API_KEY) não configurada");
        }
    }

    private HttpResponse<String> enviar(String metodo, String caminho, String jsonBody) {
        HttpResponse<String> resposta = enviarPermitindo404(metodo, caminho, jsonBody);
        verificarErro(resposta);
        return resposta;
    }

    private HttpResponse<String> enviarPermitindo404(String metodo, String caminho, String jsonBody) {
        HttpRequest.Builder builder = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + caminho))
                .timeout(Duration.ofSeconds(15))
                .header("access_token", apiKey)
                .header("Accept", "application/json")
                .header("User-Agent", "skyline-drones-backend");

        if (jsonBody != null) {
            builder.header("Content-Type", "application/json");
            builder.method(metodo, HttpRequest.BodyPublishers.ofString(jsonBody));
        } else {
            builder.method(metodo, HttpRequest.BodyPublishers.noBody());
        }

        try {
            return httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Chamada ao Asaas interrompida", e);
        } catch (IOException e) {
            throw new IllegalStateException("Falha de comunicação com o gateway Asaas", e);
        }
    }

    private void verificarErro(HttpResponse<String> resposta) {
        int status = resposta.statusCode();
        if (status >= 200 && status < 300) {
            return;
        }
        if (status == 400 || status == 422) {
            throw new AsaasRejectionException(extrairMensagemErro(resposta.body(), "Cobrança recusada pelo Asaas"));
        }
        if (status == 401 || status == 403) {
            throw new IllegalStateException("Credenciais do Asaas rejeitadas (HTTP " + status + ")");
        }
        throw new IllegalStateException("Erro inesperado do gateway Asaas (HTTP " + status + ")");
    }

    private String extrairMensagemErro(String body, String padrao) {
        if (body == null || body.isBlank()) {
            return padrao;
        }
        try {
            JsonNode root = objectMapper.readTree(body);
            JsonNode errors = root.path("errors");
            if (errors.isArray() && !errors.isEmpty()) {
                String desc = textoOuNulo(errors.get(0).path("description").asText(null));
                if (desc != null) {
                    return desc;
                }
            }
            String message = textoOuNulo(root.path("message").asText(null));
            return message != null ? message : padrao;
        } catch (JsonProcessingException e) {
            return padrao;
        }
    }

    private JsonNode lerJson(HttpResponse<String> resposta) {
        if (resposta.body() == null || resposta.body().isBlank()) {
            return objectMapper.createObjectNode();
        }
        try {
            return objectMapper.readTree(resposta.body());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Resposta JSON inválida do Asaas", e);
        }
    }

    private String serializar(Object body) {
        try {
            return objectMapper.writeValueAsString(body);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Erro ao serializar requisição para o Asaas", e);
        }
    }

    private static LocalDateTime parseDataHoraTolerante(String valor) {
        if (valor == null) {
            return null;
        }
        try {
            return LocalDateTime.parse(valor, ASAAS_DATETIME_FORMAT);
        } catch (DateTimeParseException ignored) {
            try {
                return OffsetDateTime.parse(valor).toLocalDateTime();
            } catch (DateTimeParseException ignoredAgain) {
                try {
                    return LocalDateTime.parse(valor);
                } catch (DateTimeParseException ignoredThird) {
                    try {
                        return LocalDate.parse(valor, ASAAS_DATE_FORMAT).atTime(23, 59, 59);
                    } catch (DateTimeParseException e) {
                        return null;
                    }
                }
            }
        }
    }

    private static String limparDigitos(String valor) {
        return valor == null ? "" : valor.replaceAll("\\D", "");
    }

    private static String textoOuNulo(String valor) {
        return valor != null && !valor.isBlank() ? valor.trim() : null;
    }

    private static String trimTrailingSlash(String url) {
        if (url == null) {
            return "";
        }
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
