package drones.services;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import jakarta.annotation.Priority;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Alternative;

/**
 * Stub em memória de {@link AsaasPaymentGateway} para os testes {@code @QuarkusTest}.
 */
@Alternative
@Priority(1)
@ApplicationScoped
public class InMemoryAsaasGateway implements AsaasPaymentGateway {

    private final Map<String, String> statusPorPagamento = new ConcurrentHashMap<>();
    private final List<String> cancelamentos = new CopyOnWriteArrayList<>();
    private final List<String> estornos = new CopyOnWriteArrayList<>();
    private volatile String proximaRejeicao;

    public void limpar() {
        statusPorPagamento.clear();
        cancelamentos.clear();
        estornos.clear();
        proximaRejeicao = null;
    }

    public void simularProximaRejeicao(String mensagem) {
        this.proximaRejeicao = mensagem;
    }

    public void definirStatusCobranca(String asaasPaymentId, String status) {
        statusPorPagamento.put(asaasPaymentId, status);
    }

    public List<String> getCancelamentos() {
        return List.copyOf(cancelamentos);
    }

    public List<String> getEstornos() {
        return List.copyOf(estornos);
    }

    @Override
    public String criarOuObterCliente(AsaasClienteRequest cliente) {
        return "cus_test_" + UUID.randomUUID().toString().substring(0, 8);
    }

    @Override
    public AsaasCobrancaResult criarCobranca(AsaasCobrancaRequest cobranca) {
        String rejeicao = this.proximaRejeicao;
        if (rejeicao != null) {
            this.proximaRejeicao = null;
            throw new AsaasRejectionException(rejeicao);
        }

        String paymentId = "pay_test_" + UUID.randomUUID().toString().substring(0, 8);
        statusPorPagamento.put(paymentId, "PENDING");
        String invoiceUrl = "https://sandbox.asaas.com/i/" + paymentId;

        if ("PIX".equalsIgnoreCase(cobranca.billingType())) {
            return new AsaasCobrancaResult(
                    paymentId,
                    "PENDING",
                    invoiceUrl,
                    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
                    "00020101021226830014br.gov.bcb.pix2561pix.asaas.com/qr/" + paymentId,
                    LocalDateTime.now().plusDays(1));
        }

        return new AsaasCobrancaResult(paymentId, "PENDING", invoiceUrl, null, null, null);
    }

    @Override
    public AsaasStatusResult consultarCobranca(String asaasPaymentId) {
        String status = statusPorPagamento.getOrDefault(asaasPaymentId, "PENDING");
        return new AsaasStatusResult(asaasPaymentId, status, "https://sandbox.asaas.com/i/" + asaasPaymentId);
    }

    @Override
    public void cancelarCobranca(String asaasPaymentId) {
        cancelamentos.add(asaasPaymentId);
        statusPorPagamento.put(asaasPaymentId, "DELETED");
    }

    @Override
    public void estornarCobranca(String asaasPaymentId, Double valor, String descricao) {
        estornos.add(asaasPaymentId);
        statusPorPagamento.put(asaasPaymentId, "REFUNDED");
    }
}
