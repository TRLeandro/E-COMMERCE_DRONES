package drones.services;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Contrato de integração com o gateway de pagamento Asaas.
 */
public interface AsaasPaymentGateway {

    record AsaasClienteRequest(
            String nome,
            String cpf,
            String email,
            String telefone,
            String referenciaExterna) {
    }

    record AsaasCobrancaRequest(
            String customerId,
            String billingType,
            double valor,
            LocalDate vencimento,
            String descricao,
            String referenciaExterna) {
    }

    record AsaasCobrancaResult(
            String asaasPaymentId,
            String status,
            String invoiceUrl,
            String pixQrCodeBase64,
            String pixCopiaECola,
            LocalDateTime pixExpiracao) {
    }

    record AsaasStatusResult(
            String asaasPaymentId,
            String status,
            String invoiceUrl) {
    }

    /**
     * Erro de negócio/validação devolvido pelo gateway (HTTP 400/422), não retentável.
     */
    class AsaasRejectionException extends RuntimeException {
        public AsaasRejectionException(String message) {
            super(message);
        }
    }

    String criarOuObterCliente(AsaasClienteRequest cliente);

    AsaasCobrancaResult criarCobranca(AsaasCobrancaRequest cobranca);

    AsaasStatusResult consultarCobranca(String asaasPaymentId);

    void cancelarCobranca(String asaasPaymentId);

    void estornarCobranca(String asaasPaymentId, Double valor, String descricao);
}
