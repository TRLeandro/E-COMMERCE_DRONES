package drones.services;

import java.time.LocalDate;

import drones.dto.relatorios.DashboardRelatorioResponseDTO;
import drones.dto.relatorios.TipoRelatorioCsv;

public interface RelatorioServiceInterface {

    record ArquivoExportacao(
            byte[] conteudo,
            String nomeArquivo,
            String contentType
    ) {
    }

    DashboardRelatorioResponseDTO gerarDashboard(
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit
    );

    ArquivoExportacao exportarPdf(
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit
    );

    ArquivoExportacao exportarCsv(
            TipoRelatorioCsv tipo,
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit
    );
}
