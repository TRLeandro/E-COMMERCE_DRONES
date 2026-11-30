package drones.messaging;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.function.BooleanSupplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.EstornoEstoqueMessage;
import drones.messaging.dto.TipoEmailNotificacao;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.messaging.event.EstornoEstoqueEvent;
import drones.model.usuario.Usuario;
import drones.repository.UsuarioRepository;
import drones.repository.tokenRepository;
import drones.services.ClienteService;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySink;
import jakarta.enterprise.event.Event;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class MensagemPosCommitPublisherTest {

    @Inject
    Event<EmailNotificacaoEvent> emailEvent;

    @Inject
    Event<EstornoEstoqueEvent> estornoEvent;

    @Inject
    ClienteService clienteService;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    tokenRepository tokenResetarSenhaRepository;

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    ObjectMapper objectMapper;

    @BeforeEach
    void limparSinks() {
        connector.sink("notificacoes-email-out").clear();
        connector.sink("estoque-estorno-out").clear();
    }

    @Test
    void naoDevePublicarMensagensQuandoTransacaoSofrerRollback() throws InterruptedException {
        QuarkusTransaction.begin();
        try {
            emailEvent.fire(new EmailNotificacaoEvent(
                    EmailNotificacaoMessage.recuperacaoSenha(
                            "rollback@skylinedrones.test",
                            "Rollback",
                            "TOKEN-ROLLBACK",
                            "http://localhost:4200/resetar-senha")));
            estornoEvent.fire(new EstornoEstoqueEvent(
                    EstornoEstoqueMessage.criar(999L, "Teste rollback")));
        } finally {
            QuarkusTransaction.rollback();
        }

        Thread.sleep(200);
        assertEquals(0, connector.sink("notificacoes-email-out").received().size());
        assertEquals(0, connector.sink("estoque-estorno-out").received().size());
    }

    @Test
    void devePublicarEmailRecuperacaoSenhaAposCommit() throws Exception {
        String emailCliente = QuarkusTransaction.requiringNew().call(() -> {
            Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
            return cliente.getEmail();
        });

        long tokensAntes = QuarkusTransaction.requiringNew().call(() -> tokenResetarSenhaRepository.count());
        try {
            clienteService.enviarRecuperacao(emailCliente);

            InMemorySink<String> sink = connector.sink("notificacoes-email-out");
            aguardar(() -> sink.received().size() == 1);

            EmailNotificacaoMessage msg = objectMapper.readValue(
                    sink.received().get(0).getPayload(),
                    EmailNotificacaoMessage.class);
            assertEquals(TipoEmailNotificacao.RECUPERACAO_SENHA, msg.tipo());
            assertEquals(emailCliente, msg.destinatario());
        } finally {
            QuarkusTransaction.requiringNew().run(() -> {
                long tokensDepois = tokenResetarSenhaRepository.count();
                if (tokensDepois > tokensAntes) {
                    tokenResetarSenhaRepository.delete("usuario.login = ?1", "cliente");
                }
            });
        }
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
