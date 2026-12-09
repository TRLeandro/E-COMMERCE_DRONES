package drones.services;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

import drones.dto.frete.CalculoFreteRequestDTO;
import drones.dto.frete.CalculoFreteResponseDTO;
import drones.dto.frete.ItemFreteRequestDTO;
import drones.dto.frete.OpcaoFreteResponseDTO;
import drones.exception.ValidationException;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;

@QuarkusTest
class FreteServiceTest {

    @Inject
    FreteServiceInterface freteService;

    @Test
    void deveCalcularFretePagoAbaixoDeCincoMilComDiferencaPorRegiaoEPeso() {
        CalculoFreteResponseDTO calculoTo = freteService.calcular(new CalculoFreteRequestDTO(
                "77020018",
                List.of(new ItemFreteRequestDTO(9L, 1))));
        CalculoFreteResponseDTO calculoRs = freteService.calcular(new CalculoFreteRequestDTO(
                "90010-000",
                List.of(new ItemFreteRequestDTO(9L, 1))));

        assertEquals("77020-018", calculoTo.cepDestino());
        assertEquals("TO", calculoTo.ufDestino());
        assertEquals("RS", calculoRs.ufDestino());
        assertEquals("Sul", calculoRs.regiaoDestino());
        assertEquals(350.0, calculoTo.pesoTotalGramas());

        OpcaoFreteResponseDTO ecoTo = calculoTo.opcoes().get(0);
        OpcaoFreteResponseDTO expTo = calculoTo.opcoes().get(1);
        OpcaoFreteResponseDTO ecoRs = calculoRs.opcoes().get(0);

        assertFalse(ecoTo.gratis());
        assertTrue(ecoTo.valor() > 0);
        assertTrue(expTo.valor() > ecoTo.valor());
        assertTrue(expTo.prazoDiasUteis() < ecoTo.prazoDiasUteis());
        assertTrue(ecoRs.valor() > ecoTo.valor());
    }

    @Test
    void deveConcederFreteEconomicoGratisAcimaDeCincoMil() {
        CalculoFreteResponseDTO calculo = freteService.calcular(new CalculoFreteRequestDTO(
                "01310-100",
                List.of(new ItemFreteRequestDTO(8L, 1))));

        assertEquals("SP", calculo.ufDestino());
        assertEquals(3770.0, calculo.pesoTotalGramas());

        OpcaoFreteResponseDTO economico = calculo.opcoes().get(0);
        OpcaoFreteResponseDTO expresso = calculo.opcoes().get(1);

        assertTrue(economico.gratis());
        assertEquals(0.0, economico.valor());
        assertTrue(economico.valorOriginal() > 0);
        assertFalse(expresso.gratis());
        assertTrue(expresso.valor() > 0);
    }

    @Test
    void deveRejeitarCepInvalido() {
        assertThrows(ValidationException.class, () -> freteService.calcular(new CalculoFreteRequestDTO(
                "00000-000",
                List.of(new ItemFreteRequestDTO(9L, 1)))));
    }
}
