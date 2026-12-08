package drones.resources;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import drones.model.drones.Drone;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.repository.DroneRepository;
import drones.repository.PedidoRepository;
import drones.repository.UsuarioRepository;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

@QuarkusTest
class RelatorioAdminResourceTest {

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    UsuarioRepository usuarioRepository;

    private final List<Long> pedidosCriados = new ArrayList<>();

    @AfterEach
    @Transactional
    void limparPedidosTeste() {
        for (Long id : pedidosCriados) {
            Pedido pedido = pedidoRepository.findById(id);
            if (pedido != null) {
                pedidoRepository.delete(pedido);
            }
        }
        pedidosCriados.clear();
    }

    @Test
    void anonimoDeveReceber401NosEndpointsDeRelatorio() {
        given().when().get("/admin/relatorios/dashboard").then().statusCode(401);
        given().when().get("/admin/relatorios/export/pdf").then().statusCode(401);
        given().when().get("/admin/relatorios/export/csv/top-drones").then().statusCode(401);
    }

    @Test
    @TestSecurity(user = "cliente", roles = "CLIENTE")
    void clienteDeveReceber403NosEndpointsDeRelatorio() {
        given().when().get("/admin/relatorios/dashboard").then().statusCode(403);
        given().when().get("/admin/relatorios/export/pdf").then().statusCode(403);
        given().when().get("/admin/relatorios/export/csv/top-drones").then().statusCode(403);
    }

    @Test
    @TestSecurity(user = "rhuan", roles = "ADMIN")
    void adminDeveObterDashboardComCalculosPrecisosNoPeriodoPersonalizadoEComparativo() {
        // Período atual isolado: 2025-05-01 a 2025-05-10 (10 dias)
        // Período anterior equivalente: 2025-04-21 a 2025-04-30 (10 dias)
        criarPedidoTeste(LocalDateTime.of(2025, 5, 2, 10, 0), StatusPedido.PAGO, "sp", 1L, 1, 5000.00);
        criarPedidoTeste(LocalDateTime.of(2025, 5, 5, 14, 0), StatusPedido.ENTREGUE, "RJ", 3L, 2, 2500.00);
        criarPedidoTeste(LocalDateTime.of(2025, 5, 6, 16, 0), StatusPedido.PENDENTE, "MG", 2L, 1, 9999.00);
        criarPedidoTeste(LocalDateTime.of(2025, 5, 7, 18, 0), StatusPedido.CANCELADO, "SP", 2L, 1, 8000.00);

        // Período anterior: 1 pago de 5000.00 e 1 cancelado
        criarPedidoTeste(LocalDateTime.of(2025, 4, 25, 12, 0), StatusPedido.ENVIADO, "SP", 1L, 1, 5000.00);
        criarPedidoTeste(LocalDateTime.of(2025, 4, 26, 12, 0), StatusPedido.CANCELADO, "RJ", 2L, 1, 3000.00);

        given()
                .queryParam("dataInicio", "2025-05-01")
                .queryParam("dataFim", "2025-05-10")
                .queryParam("limiteEstoqueBaixo", 5)
                .queryParam("topLimit", 5)
                .when()
                .get("/admin/relatorios/dashboard")
                .then()
                .statusCode(200)
                .body("filtro.periodo", equalTo("CUSTOM"))
                .body("filtro.dataInicio", equalTo("2025-05-01"))
                .body("filtro.dataFim", equalTo("2025-05-10"))
                .body("filtro.periodoAnteriorInicio", equalTo("2025-04-21"))
                .body("filtro.periodoAnteriorFim", equalTo("2025-04-30"))
                // Atual: 5000 + 5000 = 10000 | Anterior: 5000 => +100%
                .body("kpis.faturamentoAprovado.valorAtual", equalTo(10000.0f))
                .body("kpis.faturamentoAprovado.valorAnterior", equalTo(5000.0f))
                .body("kpis.faturamentoAprovado.variacaoPercentual", equalTo(100.0f))
                // Atual: 2 pedidos pagos | Anterior: 1 => +100%
                .body("kpis.pedidosPagos.valorAtual", equalTo(2.0f))
                .body("kpis.pedidosPagos.valorAnterior", equalTo(1.0f))
                .body("kpis.pedidosPagos.variacaoPercentual", equalTo(100.0f))
                // Ticket médio: 5000 atual vs 5000 anterior => 0%
                .body("kpis.ticketMedio.valorAtual", equalTo(5000.0f))
                .body("kpis.ticketMedio.variacaoPercentual", equalTo(0.0f))
                // Cancelamento: 1 de 4 = 25% atual vs 1 de 2 = 50% anterior => -50%
                .body("kpis.taxaCancelamento.valorAtual", equalTo(25.0f))
                .body("kpis.taxaCancelamento.valorAnterior", equalTo(50.0f))
                .body("kpis.taxaCancelamento.variacaoPercentual", equalTo(-50.0f))
                .body("kpis.totalPedidosPeriodo", equalTo(4))
                .body("kpis.pedidosCanceladosPeriodo", equalTo(1))
                .body("kpis.pedidosAguardandoEnvio", greaterThanOrEqualTo(1))
                // Top drones: 2 drones vendidos no período (PENDENTE/CANCELADO fora)
                .body("topDrones", hasSize(2))
                .body("faturamentoPorMarca", hasSize(2))
                // Vendas por UF: SP (normalizado de "sp") e RJ
                .body("vendasPorEstado", hasSize(2))
                .body("vendasPorEstado.estado", hasItem("SP"))
                .body("vendasPorEstado.estado", hasItem("RJ"))
                // Alertas de estoque <= 5 (do import.sql: Matrice 30=3, Mavic 3 Pro=4, Autel=5)
                .body("alertasEstoque.size()", greaterThanOrEqualTo(3))
                // Promoções vigentes/agendadas
                .body("promocoes.size()", greaterThanOrEqualTo(2))
                .body("promocoes.situacao", hasItem("VIGENTE"));
    }

    @Test
    @TestSecurity(user = "rhuan", roles = "ADMIN")
    void adminDeveConsultarTodoPeriodoSemComparativoAnterior() {
        given()
                .queryParam("periodo", "ALL")
                .when()
                .get("/admin/relatorios/dashboard")
                .then()
                .statusCode(200)
                .body("filtro.periodo", equalTo("ALL"))
                .body("filtro.dataInicio", nullValue())
                .body("filtro.dataFim", nullValue())
                .body("kpis.faturamentoAprovado.valorAnterior", nullValue())
                .body("kpis.faturamentoAprovado.variacaoPercentual", nullValue())
                .body("kpis.faturamentoAprovado.valorAtual", greaterThan(0.0f));
    }

    @Test
    @TestSecurity(user = "rhuan", roles = "ADMIN")
    void deveRejeitarParametrosInvalidosCom422Rfc7807() {
        given()
                .queryParam("periodo", "INVALIDO")
                .when()
                .get("/admin/relatorios/dashboard")
                .then()
                .statusCode(422)
                .body("field", equalTo("periodo"));

        given()
                .queryParam("dataInicio", "2026-06-10")
                .queryParam("dataFim", "2026-06-01")
                .when()
                .get("/admin/relatorios/dashboard")
                .then()
                .statusCode(422)
                .body("field", equalTo("dataInicio"));

        given()
                .queryParam("dataInicio", "2026-06-10")
                .when()
                .get("/admin/relatorios/dashboard")
                .then()
                .statusCode(422)
                .body("field", equalTo("dataInicio"));

        given()
                .queryParam("limiteEstoqueBaixo", -1)
                .when()
                .get("/admin/relatorios/dashboard")
                .then()
                .statusCode(422)
                .body("field", equalTo("limiteEstoqueBaixo"));

        given()
                .when()
                .get("/admin/relatorios/export/csv/inexistente")
                .then()
                .statusCode(422)
                .body("field", equalTo("tipo"));
    }

    @Test
    @TestSecurity(user = "rhuan", roles = "ADMIN")
    void adminDeveExportarPdfExecutivoValido() {
        byte[] pdfBytes = given()
                .queryParam("periodo", "30D")
                .when()
                .get("/admin/relatorios/export/pdf")
                .then()
                .statusCode(200)
                .contentType("application/pdf")
                .header("Content-Disposition", containsString("attachment; filename=\"relatorio-executivo-skyline-30d-"))
                .header("Content-Disposition", containsString(".pdf\""))
                .extract()
                .asByteArray();

        assertTrue(pdfBytes.length > 500, "PDF deve possuir conteúdo renderizado");
        String assinatura = new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII);
        assertEquals("%PDF-", assinatura, "Resposta deve iniciar com assinatura binária %PDF-");
    }

    @Test
    @TestSecurity(user = "rhuan", roles = "ADMIN")
    void adminDeveExportarTodosOsTiposDeCsvComBomUtf8() {
        String[][] casos = {
                {"top-drones", "Posicao;Drone ID;Drone;Marca;Unidades Vendidas;Receita Total (BRL);Participacao (%)"},
                {"faturamento-marcas", "Marca ID;Marca;Pedidos;Unidades Vendidas;Receita Total (BRL);Participacao (%)"},
                {"estoque-baixo", "Drone ID;Drone;Marca;Modelo;Quantidade Disponivel;Preco (BRL);Nivel Alerta"},
                {"vendas-estados", "Estado (UF);Pedidos Pagos;Receita Total (BRL);Ticket Medio (BRL);Participacao (%)"},
                {"promocoes", "Promocao ID;Nome;Desconto (%);Inicio;Fim;Situacao;Drones Vinculados"}
        };

        for (String[] caso : casos) {
            byte[] csvBytes = given()
                    .queryParam("periodo", "30D")
                    .when()
                    .get("/admin/relatorios/export/csv/" + caso[0])
                    .then()
                    .statusCode(200)
                    .contentType(containsString("text/csv"))
                    .header("Content-Disposition", containsString(".csv\""))
                    .extract()
                    .asByteArray();

            String conteudo = new String(csvBytes, StandardCharsets.UTF_8);
            assertTrue(conteudo.startsWith("\uFEFF"), "CSV " + caso[0] + " deve iniciar com BOM UTF-8");
            assertTrue(conteudo.contains(caso[1]), "CSV " + caso[0] + " deve conter o cabeçalho esperado");
        }
    }

    @Transactional
    Long criarPedidoTeste(
            LocalDateTime dataPedido,
            StatusPedido status,
            String estadoEntrega,
            Long droneId,
            int quantidade,
            double precoUnitario) {
        Usuario cliente = usuarioRepository.find("login", "cliente").firstResult();
        Drone drone = droneRepository.findById(droneId);

        Pedido pedido = new Pedido();
        pedido.setUsuario(cliente);
        pedido.setDataPedido(dataPedido);
        pedido.setStatusPedido(status);
        pedido.setRuaEntrega("Rua Teste, 100");
        pedido.setBairroEntrega("Centro");
        pedido.setCidadeEntrega("Cidade Teste");
        pedido.setEstadoEntrega(estadoEntrega);
        pedido.setCepEntrega("01001-000");

        ItemPedido item = new ItemPedido();
        item.setDrone(drone);
        item.setPedido(pedido);
        item.setQuantidade(quantidade);
        item.setPrecoUnitario(precoUnitario);
        pedido.getItens().add(item);
        pedido.calcularValorTotal();

        pedidoRepository.persist(pedido);
        pedidosCriados.add(pedido.getId());
        return pedido.getId();
    }
}
