package drones.dto.pedidos;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record AsaasWebhookPayloadDTO(
        String id,
        String event,
        PaymentData payment) {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PaymentData(
            String id,
            String status,
            String externalReference,
            String description,
            String refusalReason) {
    }
}
