package drones.messaging;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

import org.eclipse.microprofile.reactive.messaging.Message;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.repository.EventoProcessadoRepository;
import io.quarkus.mailer.MockMailbox;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySource;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class EmailNotificacaoConsumerTest {

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    MockMailbox mailbox;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    EventoProcessadoRepository eventoProcessadoRepository;

    @BeforeEach
    void limparEstado() {
        mailbox.clear();
    }

    @Test
    void deveConsumirMensagemValidaEGarantirIdempotenciaPorEventoId() throws Exception {
        String destinatario = "consumer-email@skylinedrones.test";
        EmailNotificacaoMessage mensagem = EmailNotificacaoMessage.pedidoEntregue(
                destinatario,
                "Cliente Fila",
                888L,
                "Quadra 202 — Palmas/TO",
                "http://localhost:4200/minha-conta");
        String json = objectMapper.writeValueAsString(mensagem);

        InMemorySource<String> source = connector.source("notificacoes-email-in");
        source.send(json);

        aguardar(() -> QuarkusTransaction.requiringNew()
                .call(() -> eventoProcessadoRepository.jaProcessado(mensagem.eventoId())));

        assertEquals(1, mailbox.getMailMessagesSentTo(destinatario).size());

        CompletableFuture<Void> ackSegundaEntrega = new CompletableFuture<>();
        InMemorySource<Message<String>> messageSource = connector.source("notificacoes-email-in");
        messageSource.send(Message.of(
                json,
                () -> {
                    ackSegundaEntrega.complete(null);
                    return CompletableFuture.completedFuture(null);
                },
                erro -> {
                    ackSegundaEntrega.completeExceptionally(erro);
                    return CompletableFuture.completedFuture(null);
                }));

        ackSegundaEntrega.get(5, TimeUnit.SECONDS);
        assertEquals(1, mailbox.getMailMessagesSentTo(destinatario).size());
    }

    @Test
    void deveRejeitarPayloadMalformadoParaEncaminhamentoADlq() throws Exception {
        CompletableFuture<Throwable> falha = new CompletableFuture<>();
        InMemorySource<Message<String>> source = connector.source("notificacoes-email-in");

        source.send(Message.of(
                "{json-invalido",
                () -> {
                    falha.completeExceptionally(new AssertionError("Não deveria confirmar mensagem inválida"));
                    return CompletableFuture.completedFuture(null);
                },
                erro -> {
                    falha.complete(erro);
                    return CompletableFuture.completedFuture(null);
                }));

        Throwable erroRecebido = falha.get(5, TimeUnit.SECONDS);
        assertInstanceOf(IllegalArgumentException.class, erroRecebido);
        assertEquals(0, mailbox.getTotalMessagesSent());
    }

    private void aguardar(BooleanSupplier condicao) throws InterruptedException {
        long limite = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (System.nanoTime() < limite) {
            if (condicao.getAsBoolean()) {
                return;
            }
            Thread.sleep(30);
        }
        assertTrue(condicao.getAsBoolean(), "Condição não satisfeita dentro do timeout esperado");
    }
}
