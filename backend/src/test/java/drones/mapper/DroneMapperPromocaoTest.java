package drones.mapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

import drones.dto.drones.DroneResponseEcommerceDTO;
import drones.model.drones.Drone;
import drones.model.drones.Marca;
import drones.model.drones.Modelo;
import drones.model.promocao.Promocao;

class DroneMapperPromocaoTest {

    @Test
    void deveCalcularPrecoPromocionalQuandoPromocaoEstiverVigente() {
        Drone drone = criarDroneBase(5000.0);
        Promocao promocao = new Promocao();
        promocao.setNome("Semana Skyline");
        promocao.setPercentualDesconto(new BigDecimal("15.00"));
        promocao.setDataInicio(LocalDateTime.of(2026, 11, 1, 0, 0));
        promocao.setDataFim(LocalDateTime.of(2026, 12, 31, 23, 59));
        drone.setPromocao(promocao);

        DroneResponseEcommerceDTO dto = DroneMapper.toResponseEcommerceDTO(
                drone, LocalDateTime.of(2026, 12, 1, 12, 0));

        assertEquals(5000.0, dto.preco());
        assertEquals(4250.0, dto.precoPromocional());
        assertEquals(new BigDecimal("15.00"), dto.percentualDesconto());
        assertEquals("Semana Skyline", dto.nomePromocao());
    }

    @Test
    void naoDeveExporPromocaoQuandoExpiradaOuFuturaOuAusente() {
        Drone semPromo = criarDroneBase(3000.0);
        DroneResponseEcommerceDTO dtoSem = DroneMapper.toResponseEcommerceDTO(
                semPromo, LocalDateTime.of(2026, 12, 1, 12, 0));
        assertNull(dtoSem.precoPromocional());
        assertNull(dtoSem.percentualDesconto());
        assertNull(dtoSem.nomePromocao());

        Drone expirada = criarDroneBase(3000.0);
        Promocao promoExpirada = new Promocao();
        promoExpirada.setNome("Black Antiga");
        promoExpirada.setPercentualDesconto(new BigDecimal("20"));
        promoExpirada.setDataInicio(LocalDateTime.of(2026, 10, 1, 0, 0));
        promoExpirada.setDataFim(LocalDateTime.of(2026, 10, 31, 23, 59));
        expirada.setPromocao(promoExpirada);

        DroneResponseEcommerceDTO dtoExpirada = DroneMapper.toResponseEcommerceDTO(
                expirada, LocalDateTime.of(2026, 12, 1, 12, 0));
        assertNull(dtoExpirada.precoPromocional());
        assertNull(dtoExpirada.percentualDesconto());
        assertNull(dtoExpirada.nomePromocao());
    }

    private Drone criarDroneBase(double preco) {
        Marca marca = new Marca();
        marca.setNome("DJI");
        Modelo modelo = new Modelo();
        modelo.setNome("Air 3");
        modelo.setMarca(marca);

        Drone drone = new Drone();
        drone.setNome("Drone DJI Air 3");
        drone.setMarca(marca);
        drone.setModelo(modelo);
        drone.setPreco(preco);
        drone.setAtiva(true);
        return drone;
    }
}
