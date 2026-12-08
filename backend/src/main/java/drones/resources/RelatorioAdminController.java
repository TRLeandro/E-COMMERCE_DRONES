package drones.resources;

import java.time.LocalDate;

import drones.dto.relatorios.DashboardRelatorioResponseDTO;
import drones.dto.relatorios.TipoRelatorioCsv;
import drones.exception.ValidationException;
import drones.services.RelatorioServiceInterface;
import jakarta.annotation.security.RolesAllowed;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@ApplicationScoped
@Path("/admin/relatorios")
@RolesAllowed("ADMIN")
public class RelatorioAdminController {

    @Inject
    RelatorioServiceInterface relatorioService;

    @GET
    @Path("/dashboard")
    @Produces(MediaType.APPLICATION_JSON)
    public DashboardRelatorioResponseDTO obterDashboard(
            @QueryParam("periodo") @DefaultValue("30D") String periodo,
            @QueryParam("dataInicio") String dataInicio,
            @QueryParam("dataFim") String dataFim,
            @QueryParam("limiteEstoqueBaixo") Integer limiteEstoqueBaixo,
            @QueryParam("topLimit") Integer topLimit
    ) {
        return relatorioService.gerarDashboard(
                periodo,
                parseLocalDate(dataInicio, "dataInicio"),
                parseLocalDate(dataFim, "dataFim"),
                limiteEstoqueBaixo,
                topLimit
        );
    }

    @GET
    @Path("/export/pdf")
    @Produces("application/pdf")
    public Response exportarPdf(
            @QueryParam("periodo") @DefaultValue("30D") String periodo,
            @QueryParam("dataInicio") String dataInicio,
            @QueryParam("dataFim") String dataFim,
            @QueryParam("limiteEstoqueBaixo") Integer limiteEstoqueBaixo,
            @QueryParam("topLimit") Integer topLimit
    ) {
        RelatorioServiceInterface.ArquivoExportacao arquivo = relatorioService.exportarPdf(
                periodo,
                parseLocalDate(dataInicio, "dataInicio"),
                parseLocalDate(dataFim, "dataFim"),
                limiteEstoqueBaixo,
                topLimit
        );
        return Response.ok(arquivo.conteudo())
                .type(arquivo.contentType())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + arquivo.nomeArquivo() + "\"")
                .header("Cache-Control", "no-store")
                .build();
    }

    @GET
    @Path("/export/csv/{tipo}")
    @Produces("text/csv; charset=UTF-8")
    public Response exportarCsv(
            @PathParam("tipo") String tipo,
            @QueryParam("periodo") @DefaultValue("30D") String periodo,
            @QueryParam("dataInicio") String dataInicio,
            @QueryParam("dataFim") String dataFim,
            @QueryParam("limiteEstoqueBaixo") Integer limiteEstoqueBaixo,
            @QueryParam("topLimit") Integer topLimit
    ) {
        TipoRelatorioCsv tipoCsv = TipoRelatorioCsv.fromSlug(tipo);
        RelatorioServiceInterface.ArquivoExportacao arquivo = relatorioService.exportarCsv(
                tipoCsv,
                periodo,
                parseLocalDate(dataInicio, "dataInicio"),
                parseLocalDate(dataFim, "dataFim"),
                limiteEstoqueBaixo,
                topLimit
        );
        return Response.ok(arquivo.conteudo())
                .type(arquivo.contentType())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + arquivo.nomeArquivo() + "\"")
                .header("Cache-Control", "no-store")
                .build();
    }

    private LocalDate parseLocalDate(String valor, String campo) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(valor.trim());
        } catch (Exception e) {
            throw new ValidationException("Data inválida para " + campo + ". Use o formato YYYY-MM-DD", campo);
        }
    }
}
