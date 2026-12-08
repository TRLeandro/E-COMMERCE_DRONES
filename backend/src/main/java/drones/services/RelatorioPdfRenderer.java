package drones.services;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;

import drones.dto.relatorios.AlertaEstoqueDroneDTO;
import drones.dto.relatorios.DashboardRelatorioResponseDTO;
import drones.dto.relatorios.FaturamentoMarcaRelatorioDTO;
import drones.dto.relatorios.KpiMetricDTO;
import drones.dto.relatorios.PromocaoRelatorioDTO;
import drones.dto.relatorios.TopDroneRelatorioDTO;
import drones.dto.relatorios.VendaEstadoRelatorioDTO;
import io.quarkus.qute.Location;
import io.quarkus.qute.Template;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

@ApplicationScoped
public class RelatorioPdfRenderer {

    private static final Locale PT_BR = Locale.of("pt", "BR");
    private static final DateTimeFormatter DATA_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATA_HORA_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    @Inject
    @Location("relatorios/dashboard-executivo.html")
    Template dashboardExecutivoTemplate;

    public record TopDroneLinhaPdf(
            int posicao,
            String droneNome,
            String marcaNome,
            long unidadesVendidas,
            String receitaFormatada,
            String participacaoFormatada
    ) {
    }

    public record MarcaLinhaPdf(
            String marcaNome,
            long quantidadePedidos,
            long unidadesVendidas,
            String receitaFormatada,
            String participacaoFormatada
    ) {
    }

    public record EstoqueLinhaPdf(
            String droneNome,
            String marcaModelo,
            int quantidadeDisponivel,
            String precoFormatado,
            String nivelRotulo,
            boolean esgotado
    ) {
    }

    public record EstadoLinhaPdf(
            String estado,
            long quantidadePedidos,
            String receitaFormatada,
            String ticketMedioFormatado,
            String participacaoFormatada
    ) {
    }

    public record PromocaoLinhaPdf(
            String nome,
            String descontoFormatado,
            String vigencia,
            String situacaoRotulo,
            boolean vigente,
            long dronesVinculados
    ) {
    }

    public byte[] renderizarDashboardExecutivo(DashboardRelatorioResponseDTO dados) {
        String intervalo = formatarIntervalo(dados.filtro().dataInicio(), dados.filtro().dataFim());
        String intervaloAnterior = dados.filtro().periodoAnteriorInicio() != null
                && dados.filtro().periodoAnteriorFim() != null
                        ? formatarIntervalo(dados.filtro().periodoAnteriorInicio(), dados.filtro().periodoAnteriorFim())
                        : "Sem comparativo (todo o histórico)";

        List<TopDroneLinhaPdf> topDrones = montarLinhasTopDrones(dados.topDrones());
        List<MarcaLinhaPdf> marcas = montarLinhasMarcas(dados.faturamentoPorMarca());
        List<EstoqueLinhaPdf> estoque = montarLinhasEstoque(dados.alertasEstoque());
        List<EstadoLinhaPdf> estados = montarLinhasEstados(dados.vendasPorEstado());
        List<PromocaoLinhaPdf> promocoes = montarLinhasPromocoes(dados.promocoes());

        String html = dashboardExecutivoTemplate
                .data("periodoRotulo", dados.filtro().periodoRotulo())
                .data("intervalo", intervalo)
                .data("intervaloAnterior", intervaloAnterior)
                .data("geradoEm", formatarDataHora(dados.filtro().geradoEm()))
                .data("limiteEstoqueBaixo", dados.filtro().limiteEstoqueBaixo())
                .data("faturamentoAtual", formatarMoeda(dados.kpis().faturamentoAprovado().valorAtual()))
                .data("faturamentoVariacao", formatarVariacao(dados.kpis().faturamentoAprovado()))
                .data("pedidosPagosAtual", String.valueOf((long) dados.kpis().pedidosPagos().valorAtual()))
                .data("pedidosPagosVariacao", formatarVariacao(dados.kpis().pedidosPagos()))
                .data("ticketMedioAtual", formatarMoeda(dados.kpis().ticketMedio().valorAtual()))
                .data("ticketMedioVariacao", formatarVariacao(dados.kpis().ticketMedio()))
                .data("taxaCancelamentoAtual", formatarPercentual(dados.kpis().taxaCancelamento().valorAtual()))
                .data("taxaCancelamentoVariacao", formatarVariacao(dados.kpis().taxaCancelamento()))
                .data("canceladosDetalhe", dados.kpis().pedidosCanceladosPeriodo() + " de " + dados.kpis().totalPedidosPeriodo() + " pedidos")
                .data("aguardandoEnvio", dados.kpis().pedidosAguardandoEnvio())
                .data("aguardandoDetalhe", dados.kpis().pedidosPagosAguardandoSeparacao() + " pagos / " + dados.kpis().pedidosEmSeparacao() + " em separação")
                .data("topDrones", topDrones)
                .data("marcas", marcas)
                .data("alertasEstoque", estoque)
                .data("estados", estados)
                .data("promocoes", promocoes)
                .render();

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            PdfRendererBuilder builder = new PdfRendererBuilder();
            builder.useFastMode();
            builder.withHtmlContent(html, null);
            builder.toStream(baos);
            builder.run();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Falha ao renderizar o relatório executivo em PDF", e);
        }
    }

    private List<TopDroneLinhaPdf> montarLinhasTopDrones(List<TopDroneRelatorioDTO> itens) {
        java.util.ArrayList<TopDroneLinhaPdf> resultado = new java.util.ArrayList<>(itens.size());
        for (int i = 0; i < itens.size(); i++) {
            TopDroneRelatorioDTO item = itens.get(i);
            resultado.add(new TopDroneLinhaPdf(
                    i + 1,
                    item.droneNome(),
                    item.marcaNome(),
                    item.unidadesVendidas(),
                    formatarMoeda(item.receitaTotal()),
                    formatarPercentual(item.participacaoReceitaPercentual())
            ));
        }
        return resultado;
    }

    private List<MarcaLinhaPdf> montarLinhasMarcas(List<FaturamentoMarcaRelatorioDTO> itens) {
        return itens.stream()
                .map(item -> new MarcaLinhaPdf(
                        item.marcaNome(),
                        item.quantidadePedidos(),
                        item.unidadesVendidas(),
                        formatarMoeda(item.receitaTotal()),
                        formatarPercentual(item.participacaoPercentual())
                ))
                .toList();
    }

    private List<EstoqueLinhaPdf> montarLinhasEstoque(List<AlertaEstoqueDroneDTO> itens) {
        return itens.stream()
                .map(item -> new EstoqueLinhaPdf(
                        item.droneNome(),
                        item.marcaNome() + " / " + item.modeloNome(),
                        item.quantidadeDisponivel(),
                        formatarMoeda(item.preco()),
                        switch (item.nivelAlerta()) {
                            case "ESGOTADO" -> "Esgotado";
                            case "CRITICO" -> "Crítico";
                            default -> "Baixo";
                        },
                        "ESGOTADO".equals(item.nivelAlerta())
                ))
                .toList();
    }

    private List<EstadoLinhaPdf> montarLinhasEstados(List<VendaEstadoRelatorioDTO> itens) {
        return itens.stream()
                .map(item -> new EstadoLinhaPdf(
                        item.estado(),
                        item.quantidadePedidos(),
                        formatarMoeda(item.receitaTotal()),
                        formatarMoeda(item.ticketMedio()),
                        formatarPercentual(item.participacaoPercentual())
                ))
                .toList();
    }

    private List<PromocaoLinhaPdf> montarLinhasPromocoes(List<PromocaoRelatorioDTO> itens) {
        return itens.stream()
                .map(item -> new PromocaoLinhaPdf(
                        item.nome(),
                        formatarPercentual(item.percentualDesconto()),
                        formatarData(item.dataInicio()) + " a " + formatarData(item.dataFim()),
                        "VIGENTE".equals(item.situacao()) ? "Vigente" : "Agendada",
                        "VIGENTE".equals(item.situacao()),
                        item.dronesVinculados()
                ))
                .toList();
    }

    private String formatarIntervalo(LocalDate inicio, LocalDate fim) {
        if (inicio == null || fim == null) {
            return "Todo o histórico";
        }
        return inicio.format(DATA_FMT) + " a " + fim.format(DATA_FMT);
    }

    private String formatarData(LocalDateTime valor) {
        return valor == null ? "-" : valor.format(DATA_FMT);
    }

    private String formatarDataHora(LocalDateTime valor) {
        return valor == null ? "-" : valor.format(DATA_HORA_FMT);
    }

    private String formatarMoeda(double valor) {
        NumberFormat nf = NumberFormat.getCurrencyInstance(PT_BR);
        return nf.format(valor);
    }

    private String formatarPercentual(double valor) {
        return String.format(PT_BR, "%.1f%%", valor);
    }

    private String formatarPercentual(BigDecimal valor) {
        if (valor == null) {
            return "0,0%";
        }
        return formatarPercentual(valor.doubleValue());
    }

    private String formatarVariacao(KpiMetricDTO metric) {
        if (metric.valorAnterior() == null) {
            return "Sem período anterior";
        }
        if (metric.variacaoPercentual() == null) {
            return metric.valorAtual() > 0 ? "Novo no período" : "0,0% vs. anterior";
        }
        String sinal = metric.variacaoPercentual() > 0 ? "+" : "";
        return sinal + String.format(PT_BR, "%.1f%% vs. anterior", metric.variacaoPercentual());
    }
}
