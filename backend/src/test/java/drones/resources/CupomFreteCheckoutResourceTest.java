package drones.resources;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import drones.model.cupom.Cupom;
import drones.repository.CupomRepository;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;

@QuarkusTest
class CupomFreteCheckoutResourceTest {

    @Inject
    CupomRepository cupomRepository;

    @Test
    void deveCalcularFreteSemAutenticacaoERejeitarCepInvalido() {
        given()
                .contentType(ContentType.JSON)
                .body("{\"cepDestino\":\"01310-100\",\"itens\":[{\"droneId\":9,\"quantidade\":1}]}")
                .when()
                .post("/frete/calcular")
                .then()
                .statusCode(200)
                .body("ufDestino", equalTo("SP"))
                .body("opcoes.size()", equalTo(2))
                .body("opcoes[0].modalidade", equalTo("ECONOMICO"))
                .body("opcoes[1].modalidade", equalTo("EXPRESSO"));

        given()
                .contentType(ContentType.JSON)
                .body("{\"cepDestino\":\"00000-000\",\"itens\":[{\"droneId\":9,\"quantidade\":1}]}")
                .when()
                .post("/frete/calcular")
                .then()
                .statusCode(422);
    }

    @Test
    void deveExigirAdminNosEndpointsAdministrativosDeCupom() {
        given()
                .when()
                .get("/cupons/admin")
                .then()
                .statusCode(401);
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveProibirClienteDeCriarCupomAdmin() {
        given()
                .contentType(ContentType.JSON)
                .body("{}")
                .when()
                .post("/cupons/admin")
                .then()
                .statusCode(403);
    }

    @Test
    @TestSecurity(user = "admin", roles = "ADMIN")
    void adminDeveCriarListarAtualizarDesativarEExcluirCupom() {
        Integer idCriado = given()
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "codigo": "RESOURCETEST",
                          "descricao": "Cupom de teste HTTP",
                          "tipoDesconto": "VALOR_FIXO",
                          "valorDesconto": 50.00,
                          "valorMinimoPedido": 200.00,
                          "dataInicio": "2026-01-01T00:00:00",
                          "dataFim": "2027-12-31T23:59:59",
                          "limiteUsosTotal": 10,
                          "limiteUsosPorCliente": 1,
                          "ativo": true
                        }
                        """)
                .when()
                .post("/cupons/admin")
                .then()
                .statusCode(201)
                .body("codigo", equalTo("RESOURCETEST"))
                .body("situacao", equalTo("VIGENTE"))
                .extract()
                .path("id");

        given()
                .when()
                .get("/cupons/admin?termo=RESOURCETEST")
                .then()
                .statusCode(200)
                .body("items.size()", greaterThan(0));

        given()
                .contentType(ContentType.JSON)
                .body("{\"ativo\": false}")
                .when()
                .patch("/cupons/admin/" + idCriado + "/ativo")
                .then()
                .statusCode(200)
                .body("ativo", equalTo(false))
                .body("situacao", equalTo("INATIVO"));

        given()
                .when()
                .delete("/cupons/admin/" + idCriado)
                .then()
                .statusCode(204);
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveValidarAplicarEstornarCupomEGravarFreteNoCheckout() {
        int usosAntes = QuarkusTransaction.requiringNew().call(() ->
                cupomRepository.findByCodigoIgnoreCase("BEMVINDO10").orElseThrow().getUsosAtuais());

        given()
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "codigo": "bemvindo10",
                          "itens": [{"droneId": 9, "quantidade": 1}],
                          "enderecoId": 3,
                          "modalidadeFrete": "EXPRESSO"
                        }
                        """)
                .when()
                .post("/cupons/validar")
                .then()
                .statusCode(200)
                .body("valido", equalTo(true))
                .body("codigo", equalTo("BEMVINDO10"))
                .body("valorDesconto", equalTo(89.9f));

        Integer pedidoId = given()
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "enderecoId": 3,
                          "itens": [{"droneId": 9, "quantidade": 1}],
                          "metodoPagamento": "PIX",
                          "modalidadeFrete": "EXPRESSO",
                          "codigoCupom": "BEMVINDO10"
                        }
                        """)
                .when()
                .post("/pedidos/checkout")
                .then()
                .statusCode(201)
                .body("pedido.cupomCodigo", equalTo("BEMVINDO10"))
                .body("pedido.modalidadeFrete", equalTo("EXPRESSO"))
                .body("pedido.subtotalItens", equalTo(899.0f))
                .body("pedido.valorDesconto", equalTo(89.9f))
                .body("pedido.valorFrete", greaterThan(0.0f))
                .body("pedido.prazoEntregaDias", notNullValue())
                .extract()
                .path("pedido.id");

        int usosDepoisCheckout = QuarkusTransaction.requiringNew().call(() ->
                cupomRepository.findByCodigoIgnoreCase("BEMVINDO10").orElseThrow().getUsosAtuais());
        assertEquals(usosAntes + 1, usosDepoisCheckout);

        // Cliente com limite 1 por cliente não pode reutilizar enquanto ativo
        given()
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "codigo": "BEMVINDO10",
                          "itens": [{"droneId": 9, "quantidade": 1}],
                          "enderecoId": 3,
                          "modalidadeFrete": "ECONOMICO"
                        }
                        """)
                .when()
                .post("/cupons/validar")
                .then()
                .statusCode(422);

        // Ao cancelar o pedido, o uso do cupom deve ser estornado automaticamente
        given()
                .when()
                .patch("/pedidos/" + pedidoId + "/cancelar")
                .then()
                .statusCode(200)
                .body("statusPedido", equalTo("CANCELADO"));

        int usosAposCancelamento = QuarkusTransaction.requiringNew().call(() ->
                cupomRepository.findByCodigoIgnoreCase("BEMVINDO10").orElseThrow().getUsosAtuais());
        assertEquals(usosAntes, usosAposCancelamento);

        // Após estorno, cliente volta a poder validar o cupom
        Boolean validoNovamente = given()
                .contentType(ContentType.JSON)
                .body("""
                        {
                          "codigo": "BEMVINDO10",
                          "itens": [{"droneId": 9, "quantidade": 1}],
                          "enderecoId": 3,
                          "modalidadeFrete": "ECONOMICO"
                        }
                        """)
                .when()
                .post("/cupons/validar")
                .then()
                .statusCode(200)
                .extract()
                .path("valido");
        assertTrue(validoNovamente);
    }
}
