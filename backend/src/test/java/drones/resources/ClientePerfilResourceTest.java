package drones.resources;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import drones.model.usuario.Usuario;
import drones.repository.UsuarioRepository;
import drones.services.InMemoryKeycloakIdentityProvider;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;

@QuarkusTest
class ClientePerfilResourceTest {

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    InMemoryKeycloakIdentityProvider keycloakProvider;

    @AfterEach
    void restaurarClientePadrao() {
        QuarkusTransaction.requiringNew().run(() -> {
            Usuario cliente = usuarioRepository.findById(2L);
            if (cliente != null) {
                cliente.setNomeCompleto("Lucas Silva");
                cliente.setCpf("555.666.777-88");
                cliente.setTelefone("(63) 98444-5555");
            }
        });
        keycloakProvider.reset();
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveRetornar422QuandoAtualizarPerfilComCpfJaPertencenteAOutroUsuarioComMascara() {
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "nomeCompleto", "Lucas Silva Atualizado",
                        "cpf", "111.222.333-44",
                        "telefone", "(63) 99243-7998"
                ))
        .when()
                .put("/clientes")
        .then()
                .statusCode(422)
                .contentType(containsString("application/problem+json"))
                .body("field", equalTo("cpf"))
                .body("detail", equalTo("CPF já cadastrado para outro usuário."))
                .body("errors[0].field", equalTo("cpf"))
                .body("errors[0].message", equalTo("CPF já cadastrado para outro usuário."));

        Usuario cliente = usuarioRepository.findById(2L);
        assertEquals("555.666.777-88", cliente.getCpf());
        assertEquals("Lucas Silva", cliente.getNomeCompleto());
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveRetornar422QuandoAtualizarPerfilComCpfDuplicadoSemMascara() {
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "nomeCompleto", "Lucas Silva Atualizado",
                        "cpf", "11122233344",
                        "telefone", "(63) 99243-7998"
                ))
        .when()
                .put("/clientes")
        .then()
                .statusCode(422)
                .contentType(containsString("application/problem+json"))
                .body("field", equalTo("cpf"))
                .body("detail", equalTo("CPF já cadastrado para outro usuário."));

        Usuario cliente = usuarioRepository.findById(2L);
        assertEquals("555.666.777-88", cliente.getCpf());
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void deveAtualizarPerfilComSucessoMantendoProprioCpfComOuSemMascara() {
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "nomeCompleto", "Lucas Silva Junior",
                        "cpf", "555.666.777-88",
                        "telefone", "(63) 98888-7777"
                ))
        .when()
                .put("/clientes")
        .then()
                .statusCode(200)
                .body("nomeCompleto", equalTo("Lucas Silva Junior"))
                .body("cpf", equalTo("555.666.777-88"))
                .body("telefone", equalTo("(63) 98888-7777"));

        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "nomeCompleto", "Lucas Silva Neto",
                        "cpf", "55566677788",
                        "telefone", "(63) 98888-6666"
                ))
        .when()
                .put("/clientes")
        .then()
                .statusCode(200)
                .body("nomeCompleto", equalTo("Lucas Silva Neto"))
                .body("cpf", equalTo("55566677788"));
    }

    @Test
    void deveRetornar401QuandoAtualizarPerfilSemAutenticacao() {
        given()
                .contentType(ContentType.JSON)
                .body(Map.of(
                        "nomeCompleto", "Visitante Anonimo",
                        "cpf", "999.888.777-66",
                        "telefone", "(63) 99243-7998"
                ))
        .when()
                .put("/clientes")
        .then()
                .statusCode(401);
    }
}
