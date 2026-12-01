package drones.resources;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.TipoEmailNotificacao;
import drones.model.usuario.TokenResetarSenha;
import drones.model.usuario.Usuario;
import drones.repository.UsuarioRepository;
import drones.repository.tokenRepository;
import drones.services.EmailService;
import drones.services.InMemoryKeycloakIdentityProvider;
import io.quarkus.mailer.MockMailbox;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySink;
import io.vertx.ext.mail.MailMessage;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class RecuperacaoSenhaResourceTest {

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    tokenRepository tokenResetarSenhaRepository;

    @Inject
    InMemoryKeycloakIdentityProvider keycloakProvider;

    @Inject
    EmailService emailService;

    @Inject
    MockMailbox mailbox;

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    ObjectMapper objectMapper;

    @BeforeEach
    void prepararAmbiente() {
        connector.sink("notificacoes-email-out").clear();
        mailbox.clear();
    }

    @AfterEach
    void limparDadosDeTeste() {
        QuarkusTransaction.requiringNew().run(() -> {
            tokenResetarSenhaRepository.deleteAll();
            usuarioRepository.find("id > 2").list().forEach(usuarioRepository::delete);
            Usuario cliente = usuarioRepository.findById(2L);
            if (cliente != null) {
                cliente.setAtivo(true);
            }
        });
        keycloakProvider.reset();
        connector.sink("notificacoes-email-out").clear();
        mailbox.clear();
    }

    @Test
    void deveGerarCodigo6DigitosComExpiracao5MinEnviarEmailERedefinirSenhaComSucesso() throws Exception {
        criarClienteDeTeste("piloto_reset", "piloto.reset@example.com", "senhaAntiga123");

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "PILOTO.RESET@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(200);

        TokenResetarSenha tokenSalvo = QuarkusTransaction.requiringNew().call(() -> {
            Usuario usuario = usuarioRepository.findByEmailIgnoreCase("piloto.reset@example.com");
            return tokenResetarSenhaRepository.findAtivoMaisRecentePorUsuario(usuario.getId());
        });

        assertNotNull(tokenSalvo);
        assertTrue(tokenSalvo.getToken().matches("^\\d{6}$"), "Código deve conter exatamente 6 dígitos numéricos");
        assertFalse(tokenSalvo.isUsado());
        assertEquals(0, tokenSalvo.getTentativas());
        assertEquals(Duration.ofMinutes(5), Duration.between(tokenSalvo.getCriadoEm(), tokenSalvo.getExpiracao()));

        InMemorySink<String> sink = connector.sink("notificacoes-email-out");
        aguardar(() -> !sink.received().isEmpty());

        EmailNotificacaoMessage msg = objectMapper.readValue(
                sink.received().get(0).getPayload(),
                EmailNotificacaoMessage.class);
        assertEquals(TipoEmailNotificacao.RECUPERACAO_SENHA, msg.tipo());
        assertEquals("piloto.reset@example.com", msg.destinatario());
        assertEquals(tokenSalvo.getToken(), msg.tokenRecuperacao());
        assertTrue(msg.linkAcao().contains("/resetar-senha?email=piloto.reset%40example.com"));

        emailService.enviarNotificacao(msg);
        List<MailMessage> emails = mailbox.getMailMessagesSentTo("piloto.reset@example.com");
        assertEquals(1, emails.size());
        assertTrue(emails.get(0).getHtml().contains(tokenSalvo.getToken()));
        assertTrue(emails.get(0).getHtml().contains("5 minutos"));
        assertTrue(emails.get(0).getText().contains(tokenSalvo.getToken()));
        assertTrue(emails.get(0).getText().contains("5 minutos"));

        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.reset@example.com",
                        "token", tokenSalvo.getToken(),
                        "novaSenha", "novaSenhaForte456"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(200);

        Boolean marcadoComoUsado = QuarkusTransaction.requiringNew().call(() -> {
            TokenResetarSenha atualizado = tokenResetarSenhaRepository.findById(tokenSalvo.getId());
            return atualizado != null && atualizado.isUsado();
        });
        assertTrue(marcadoComoUsado);

        // Nova senha funciona no login e a antiga deixa de funcionar
        given()
                .contentType(ContentType.JSON)
                .body(Map.of("login", "piloto_reset", "senha", "novaSenhaForte456"))
        .when()
                .post("/auth/login")
        .then()
                .statusCode(200)
                .body("usuario.login", equalTo("piloto_reset"));

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("login", "piloto_reset", "senha", "senhaAntiga123"))
        .when()
                .post("/auth/login")
        .then()
                .statusCode(401);

        // Reutilizar o mesmo código deve falhar
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.reset@example.com",
                        "token", tokenSalvo.getToken(),
                        "novaSenha", "outraSenha789"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("token"));
    }

    @Test
    void deveInvalidarCodigoAnteriorQuandoSolicitarNovoCodigo() {
        criarClienteDeTeste("piloto_reenvio", "piloto.reenvio@example.com", "senhaInicial1");

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "piloto.reenvio@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(200);

        TokenResetarSenha primeiroToken = buscarTokenAtivo("piloto.reenvio@example.com");
        assertNotNull(primeiroToken);

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "piloto.reenvio@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(200);

        TokenResetarSenha segundoToken = buscarTokenAtivo("piloto.reenvio@example.com");
        assertNotNull(segundoToken);
        assertNotEquals(primeiroToken.getId(), segundoToken.getId());

        Boolean primeiroInvalidado = QuarkusTransaction.requiringNew().call(() ->
                tokenResetarSenhaRepository.findById(primeiroToken.getId()).isUsado());
        assertTrue(primeiroInvalidado);

        if (!primeiroToken.getToken().equals(segundoToken.getToken())) {
            given()
                    .contentType(ContentType.JSON)
                    .body(Map.of(
                            "email", "piloto.reenvio@example.com",
                            "token", primeiroToken.getToken(),
                            "novaSenha", "novaSenha999"))
            .when()
                    .post("/clientes/resetar-senha")
            .then()
                    .statusCode(422)
                    .body("field", equalTo("token"));
        }

        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.reenvio@example.com",
                        "token", segundoToken.getToken(),
                        "novaSenha", "novaSenha999"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(200);
    }

    @Test
    void deveRejeitarCodigoExpiradoApos5MinutosEMarcarComoUsado() {
        criarClienteDeTeste("piloto_expirado", "piloto.expirado@example.com", "senhaInicial1");

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "piloto.expirado@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(200);

        TokenResetarSenha token = buscarTokenAtivo("piloto.expirado@example.com");
        QuarkusTransaction.requiringNew().run(() -> {
            TokenResetarSenha gerenciado = tokenResetarSenhaRepository.findById(token.getId());
            gerenciado.setExpiracao(LocalDateTime.now().minusSeconds(1));
        });

        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.expirado@example.com",
                        "token", token.getToken(),
                        "novaSenha", "novaSenha123"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("token"))
                .body("detail", containsString("Código expirado"));

        Boolean marcadoComoUsado = QuarkusTransaction.requiringNew().call(() ->
                tokenResetarSenhaRepository.findById(token.getId()).isUsado());
        assertTrue(marcadoComoUsado);
    }

    @Test
    void deveBloquearCodigoApos5TentativasIncorretasEPersistirContador() {
        criarClienteDeTeste("piloto_bruteforce", "piloto.bruteforce@example.com", "senhaInicial1");

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "piloto.bruteforce@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(200);

        TokenResetarSenha token = buscarTokenAtivo("piloto.bruteforce@example.com");
        String codigoErrado = token.getToken().equals("000000") ? "999999" : "000000";

        for (int tentativa = 1; tentativa <= 4; tentativa++) {
            int restantesEsperados = 5 - tentativa;
            given()
                    .contentType(ContentType.JSON)
                    .body(Map.of(
                            "email", "piloto.bruteforce@example.com",
                            "token", codigoErrado,
                            "novaSenha", "novaSenha123"))
            .when()
                    .post("/clientes/resetar-senha")
            .then()
                    .statusCode(422)
                    .body("field", equalTo("token"))
                    .body("detail", containsString("Restam " + restantesEsperados));

            int tentativasPersistidas = QuarkusTransaction.requiringNew().call(() ->
                    tokenResetarSenhaRepository.findById(token.getId()).getTentativas());
            assertEquals(tentativa, tentativasPersistidas);
        }

        // 5ª tentativa incorreta bloqueia o código
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.bruteforce@example.com",
                        "token", codigoErrado,
                        "novaSenha", "novaSenha123"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("token"))
                .body("detail", containsString("Número máximo de tentativas excedido"));

        TokenResetarSenha tokenAposBloqueio = QuarkusTransaction.requiringNew().call(() ->
                tokenResetarSenhaRepository.findById(token.getId()));
        assertEquals(5, tokenAposBloqueio.getTentativas());
        assertTrue(tokenAposBloqueio.isUsado());

        // Mesmo informando o código correto agora, continua bloqueado
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.bruteforce@example.com",
                        "token", token.getToken(),
                        "novaSenha", "novaSenha123"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("token"));
    }

    @Test
    void deveImpedirUsoDeCodigoDeOutroUsuarioERejeitarEmailNaoCadastradoOuInativo() {
        criarClienteDeTeste("piloto_a", "piloto.a@example.com", "senhaA123");
        criarClienteDeTeste("piloto_b", "piloto.b@example.com", "senhaB123");

        // Email não cadastrado
        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "nao.existe@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("email"))
                .body("detail", containsString("Email não encontrado"));

        // Gera código para piloto_a e tenta usar no email de piloto_b
        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "piloto.a@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(200);

        TokenResetarSenha tokenA = buscarTokenAtivo("piloto.a@example.com");

        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "piloto.b@example.com",
                        "token", tokenA.getToken(),
                        "novaSenha", "senhaInvadida123"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("token"));

        // Usuário inativo não pode solicitar recuperação
        QuarkusTransaction.requiringNew().run(() -> {
            Usuario b = usuarioRepository.findByEmailIgnoreCase("piloto.b@example.com");
            b.setAtivo(false);
        });

        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "piloto.b@example.com"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(422)
                .body("field", equalTo("email"));
    }

    @Test
    void deveValidarFormatoDosCamposNosEndpointsDeRecuperacao() {
        given()
                .contentType(ContentType.JSON)
                .body(Map.of("email", "email-invalido"))
        .when()
                .post("/clientes/esqueci-senha")
        .then()
                .statusCode(422)
                .contentType(containsString("application/problem+json"));

        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "email", "cliente@example.com",
                        "token", "123",
                        "novaSenha", "12345"))
        .when()
                .post("/clientes/resetar-senha")
        .then()
                .statusCode(422)
                .contentType(containsString("application/problem+json"));
    }

    private void criarClienteDeTeste(String login, String email, String senha) {
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "login", login,
                        "senha", senha,
                        "email", email))
        .when()
                .post("/clientes")
        .then()
                .statusCode(201);
    }

    private TokenResetarSenha buscarTokenAtivo(String email) {
        return QuarkusTransaction.requiringNew().call(() -> {
            Usuario usuario = usuarioRepository.findByEmailIgnoreCase(email);
            return tokenResetarSenhaRepository.findAtivoMaisRecentePorUsuario(usuario.getId());
        });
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
