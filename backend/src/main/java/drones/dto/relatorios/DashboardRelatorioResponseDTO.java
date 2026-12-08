package drones.dto.relatorios;

import java.util.List;

public record DashboardRelatorioResponseDTO(
        FiltroRelatorioResponseDTO filtro,
        KpisExecutivosResponseDTO kpis,
        List<TopDroneRelatorioDTO> topDrones,
        List<FaturamentoMarcaRelatorioDTO> faturamentoPorMarca,
        List<AlertaEstoqueDroneDTO> alertasEstoque,
        List<VendaEstadoRelatorioDTO> vendasPorEstado,
        List<PromocaoRelatorioDTO> promocoes
) {
}
