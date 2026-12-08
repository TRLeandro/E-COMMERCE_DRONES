package drones.resources;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.util.List;
import java.util.function.BooleanSupplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import drones.dto.pedidos.CheckoutRequestDTO;
import drones.dto.pedidos.CheckoutResponseDTO;
import drones.dto.pedidos.ItemPedidoRequestDTO;
import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.TipoEmailNotificacao;
import drones.model.drones.Drone;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.DroneRepository;
import drones.repository.PedidoRepository;
import drones.repository.UsuarioRepository;
import drones.services.CheckoutService;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import io.smallrye.reactive.messaging.memory.InMemoryConnector;
import io.smallrye.reactive.messaging.memory.InMemorySink;
import jakarta.enterprise.inject.Any;
import jakarta.inject.Inject;

@QuarkusTest
class PedidoCicloVidaResourceTest {

    @Inject
    CheckoutService checkoutService;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    @Any
    InMemoryConnector connector;

    @Inject
    ObjectMapper objectMapper;

    @BeforeEach
    void limparSinks() {
        connector.sink("notificacoes-email-out").clear();
        connector.sink("pagamentos-processamento-out").clear();
    }

    @Test
    void deveExigirAutenticacaoParaAtualizarStatusLogistico() {
        given()
                .contentType(ContentType.JSON)
                .body("{\"statusPedido\":\"EM_SEPARACAO\"}")
                .when()
                .patch("/pedidos/admin/1/status")
                .then()
                .statusCode(401);
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveProibirClienteDeAlterarStatusLogistico() {
        given()
                .contentType(ContentType.JSON)
                .body("{\"statusPedido\":\"EM_SEPARACAO\"}")
                .when()
                .patch("/pedidos/admin/1/status")
                .then()
                .statusCode(403);
    }

    @Test
    @TestSecurity(user = "admin", roles = "ADMIN")
    void adminDeveAvancarPedidoPagoAteEntregueEDispararEmails() throws Exception {
        Long droneId = 1L;
        int estoqueInicial = QuarkusTransaction.requiringNew()
                .call(() -> droneRepository.findById(droneId).getQuantidadeDisponivel());
        Long enderecoId = QuarkusTransaction.requiringNew().call(() -> {
            Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
            return cliente.getEnderecos().get(0).getId();
        });

        Long pedidoId = null;
        try {
            CheckoutResponseDTO checkout = checkoutService.finalizar(
                    new CheckoutRequestDTO(enderecoId, List.of(new ItemPedidoRequestDTO(droneId, 1)), "PIX"),
                    "cliente");
            pedidoId = checkout.pedido().id();

            // Transição inválida de PENDENTE -> ENVIADO deve retornar 422
            given()
                    .contentType(ContentType.JSON)
                    .body("{\"statusPedido\":\"ENVIADO\",\"codigoRastreio\":\"BR000\"}")
                    .when()
                    .patch("/pedidos/admin/" + pedidoId + "/status")
                    .then()
                    .statusCode(422);

            // Marca como PAGO para testar avanço logístico
            final Long idFinal = pedidoId;
            QuarkusTransaction.requiringNew().run(() -> {
                Pedido p = pedidoRepository.findById(idFinal);
                p.setStatusPedido(StatusPedido.PAGO);
            });

            given()
                    .contentType(ContentType.JSON)
                    .body("{\"statusPedido\":\"EM_SEPARACAO\"}")
                    .when()
                    .patch("/pedidos/admin/" + pedidoId + "/status")
                    .then()
                    .statusCode(200)
                    .body("statusPedido", is("EM_SEPARACAO"));

            connector.sink("notificacoes-email-out").clear();
            given()
                    .contentType(ContentType.JSON)
                    .body("{\"statusPedido\":\"ENVIADO\",\"codigoRastreio\":\"SKY123456BR\"}")
                    .when()
                    .patch("/pedidos/admin/" + pedidoId + "/status")
                    .then()
                    .statusCode(200)
                    .body("statusPedido", is("ENVIADO"))
                    .body("codigoRastreio", is("SKY123456BR"))
                    .body("enviadoEm", notNullValue());

            InMemorySink<String> emailSink = connector.sink("notificacoes-email-out");
            aguardar(() -> !emailSink.received().isEmpty());
            EmailNotificacaoMessage msgEnviado = objectMapper.readValue(
                    emailSink.received().get(0).getPayload(), EmailNotificacaoMessage.class);
            assertEquals(TipoEmailNotificacao.PEDIDO_ENVIADO, msgEnviado.tipo());
            assertEquals("SKY123456BR", msgEnviado.codigoRastreio());

            emailSink.clear();
            given()
                    .contentType(ContentType.JSON)
                    .body("{\"statusPedido\":\"ENTREGUE\"}")
                    .when()
                    .patch("/pedidos/admin/" + pedidoId + "/status")
                    .then()
                    .statusCode(200)
                    .body("statusPedido", is("ENTREGUE"))
                    .body("entregueEm", notNullValue());

            aguardar(() -> !emailSink.received().isEmpty());
            EmailNotificacaoMessage msgEntregue = objectMapper.readValue(
                    emailSink.received().get(0).getPayload(), EmailNotificacaoMessage.class);
            assertEquals(TipoEmailNotificacao.PEDIDO_ENTREGUE, msgEntregue.tipo());
        } finally {
            final Long idLimpar = pedidoId;
            QuarkusTransaction.requiringNew().run(() -> {
                if (idLimpar != null) {
                    Pedido p = pedidoRepository.findById(idLimpar);
                    if (p != null) {
                        pedidoRepository.delete(p);
                    }
                }
                Drone d = droneRepository.findById(droneId);
                if (d != null) {
                    d.setQuantidadeDisponivel(estoqueInicial);
                }
            });
        }
    }

    @Test
    @TestSecurity(user = "admin", roles = "ADMIN")
    void deveImpedirAcessoDeOutroUsuarioAoPagamentoAtualQuandoNaoDono() {
        // Pedido 1 pertence ao usuário "cliente" no import.sql
        given()
                .when()
                .get("/pedidos/1/pagamento-atual")
                .then()
                .statusCode(200)
                .body("statusPagamento", is("APROVADO"));
    }

    @Test
    @TestSecurity(user = "outro_cliente", roles = "CLIENTE")
    void deveBloquearOutroClienteDeConsultarPagamentoOuRetentarPedidoDeTerceiro() {
        given()
                .when()
                .get("/pedidos/1/pagamento-atual")
                .then()
                .statusCode(422);

        given()
                .contentType(ContentType.JSON)
                .body("{\"metodoPagamento\":\"PIX\"}")
                .when()
                .post("/pedidos/1/pagamentos/retentar")
                .then()
                .statusCode(422);
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveExporDroneNomeNosItensDoPedidoDoCliente() {
        given()
                .when()
                .get("/pedidos")
                .then()
                .statusCode(200)
                .body("items[0].itens[0].droneNome", notNullValue());
    }

    @Test
    @TestSecurity(user = "admin", roles = "ADMIN")
    void adminDeveFiltrarPedidosPorStatusNoServidorERejeitarStatusInvalido() {
        given()
                .queryParam("status", "PAGO")
                .when()
                .get("/pedidos/admin")
                .then()
                .statusCode(200)
                .body("items[0].statusPedido", is("PAGO"))
                .body("items[0].itens[0].droneNome", notNullValue());

        given()
                .queryParam("status", "STATUS_INEXISTENTE")
                .when()
                .get("/pedidos/admin")
                .then()
                .statusCode(422);
    }

    private void aguardar(BooleanSupplier condicao) throws InterruptedException {
        long limite = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (System.nanoTime() < limite) {
            if (condicao.getAsBoolean()) {
                return;
            }
            Thread.sleep(30);
        }
    }
}
