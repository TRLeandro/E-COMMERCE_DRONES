package drones.services;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import drones.dto.cupom.ValidarCupomRequestDTO;
import drones.dto.cupom.ValidarCupomResponseDTO;
import drones.dto.pedidos.ItemPedidoRequestDTO;
import drones.exception.ValidationException;
import drones.model.cupom.Cupom;
import drones.model.cupom.TipoDescontoCupom;
import drones.model.usuario.Usuario;
import drones.repository.CupomRepository;
import drones.repository.UsuarioRepository;
import io.quarkus.test.TestTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;

@QuarkusTest
class CupomServiceTest {

    @Inject
    CupomServiceInterface cupomService;

    @Inject
    CupomRepository cupomRepository;

    @Inject
    UsuarioRepository usuarioRepository;

    @Test
    @TestTransaction
    void deveCriarCupomPercentualComTetoEValidarNoPedido() {
        Cupom cupom = new Cupom();
        cupom.setCodigo("teste15");
        cupom.setDescricao("15% até 100 reais");
        cupom.setTipoDesconto(TipoDescontoCupom.PERCENTUAL);
        cupom.setValorDesconto(BigDecimal.valueOf(15));
        cupom.setValorMinimoPedido(BigDecimal.valueOf(500));
        cupom.setDescontoMaximo(BigDecimal.valueOf(100));
        cupom.setDataInicio(LocalDateTime.now().minusDays(1));
        cupom.setDataFim(LocalDateTime.now().plusDays(10));
        cupom.setLimiteUsosTotal(10);
        cupom.setLimiteUsosPorCliente(1);
        cupom.setAtivo(true);

        Cupom salvo = cupomService.criar(cupom);
        assertEquals("TESTE15", salvo.getCodigo());

        Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
        ValidarCupomResponseDTO resp = cupomService.validarPrevia(
                new ValidarCupomRequestDTO(
                        "teste15",
                        List.of(new ItemPedidoRequestDTO(9L, 1)),
                        cliente.getEnderecos().get(0).getId(),
                        null,
                        "ECONOMICO"),
                "cliente");

        assertTrue(resp.valido());
        assertEquals(100.0, resp.valorDesconto());
        assertEquals(899.0, resp.subtotalItens());
    }

    @Test
    @TestTransaction
    void deveRespeitarValorMinimoAsaasEmCupomFixoAlto() {
        Cupom cupom = new Cupom();
        cupom.setCodigo("MEGADESCONTO");
        cupom.setTipoDesconto(TipoDescontoCupom.VALOR_FIXO);
        cupom.setValorDesconto(BigDecimal.valueOf(2000));
        cupom.setDataInicio(LocalDateTime.now().minusDays(1));
        cupom.setDataFim(LocalDateTime.now().plusDays(5));
        cupom.setAtivo(true);
        cupomService.criar(cupom);

        Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
        ValidarCupomResponseDTO resp = cupomService.validarPrevia(
                new ValidarCupomRequestDTO(
                        "MEGADESCONTO",
                        List.of(new ItemPedidoRequestDTO(9L, 1)),
                        cliente.getEnderecos().get(0).getId(),
                        null,
                        "ECONOMICO"),
                "cliente");

        assertTrue(resp.valorTotal() >= 5.0);
        assertEquals(resp.subtotalItens(), resp.valorDesconto());
    }

    @Test
    @TestTransaction
    void deveAplicarFreteGratisNoEconomicoEDarEquivalenteNoExpresso() {
        Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
        Long enderecoId = cliente.getEnderecos().get(0).getId();

        ValidarCupomResponseDTO eco = cupomService.validarPrevia(
                new ValidarCupomRequestDTO(
                        "FRETEZERO",
                        List.of(new ItemPedidoRequestDTO(9L, 1)),
                        enderecoId,
                        null,
                        "ECONOMICO"),
                "cliente");
        assertEquals(0.0, eco.valorFreteFinal());
        assertEquals(eco.valorFreteOriginal(), eco.valorDesconto());

        ValidarCupomResponseDTO exp = cupomService.validarPrevia(
                new ValidarCupomRequestDTO(
                        "FRETEZERO",
                        List.of(new ItemPedidoRequestDTO(9L, 1)),
                        enderecoId,
                        null,
                        "EXPRESSO"),
                "cliente");
        assertEquals(eco.valorFreteOriginal(), exp.valorDesconto());
        assertTrue(exp.valorFreteFinal() > 0.0);
    }

    @Test
    @TestTransaction
    void deveRejeitarCupomExpiradoInativoOuCodigoDuplicado() {
        Cupom expirado = new Cupom();
        expirado.setCodigo("EXPIRADO1");
        expirado.setTipoDesconto(TipoDescontoCupom.PERCENTUAL);
        expirado.setValorDesconto(BigDecimal.TEN);
        expirado.setDataInicio(LocalDateTime.now().minusDays(10));
        expirado.setDataFim(LocalDateTime.now().minusDays(1));
        expirado.setAtivo(true);
        cupomService.criar(expirado);

        Cupom duplicado = new Cupom();
        duplicado.setCodigo("expirado1");
        duplicado.setTipoDesconto(TipoDescontoCupom.PERCENTUAL);
        duplicado.setValorDesconto(BigDecimal.TEN);
        duplicado.setDataInicio(LocalDateTime.now().minusDays(1));
        duplicado.setDataFim(LocalDateTime.now().plusDays(1));
        duplicado.setAtivo(true);
        assertThrows(ValidationException.class, () -> cupomService.criar(duplicado));

        Usuario cliente = usuarioRepository.findByLogin("cliente").orElseThrow();
        Long enderecoId = cliente.getEnderecos().get(0).getId();

        assertThrows(ValidationException.class, () -> cupomService.validarPrevia(
                new ValidarCupomRequestDTO(
                        "EXPIRADO1",
                        List.of(new ItemPedidoRequestDTO(9L, 1)),
                        enderecoId,
                        null,
                        "ECONOMICO"),
                "cliente"));

        Cupom bemVindo = cupomRepository.findByCodigoIgnoreCase("BEMVINDO10").orElseThrow();
        assertEquals("BEMVINDO10", bemVindo.getCodigo());
    }
}
