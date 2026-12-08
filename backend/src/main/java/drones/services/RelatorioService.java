package drones.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import drones.dto.relatorios.AlertaEstoqueDroneDTO;
import drones.dto.relatorios.DashboardRelatorioResponseDTO;
import drones.dto.relatorios.FaturamentoMarcaRelatorioDTO;
import drones.dto.relatorios.FiltroRelatorioResponseDTO;
import drones.dto.relatorios.KpiMetricDTO;
import drones.dto.relatorios.KpisExecutivosResponseDTO;
import drones.dto.relatorios.PeriodoRelatorio;
import drones.dto.relatorios.PromocaoRelatorioDTO;
import drones.dto.relatorios.TipoRelatorioCsv;
import drones.dto.relatorios.TopDroneRelatorioDTO;
import drones.dto.relatorios.VendaEstadoRelatorioDTO;
import drones.exception.ValidationException;
import drones.repository.RelatorioRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

@ApplicationScoped
public class RelatorioService implements RelatorioServiceInterface {

    public static final int LIMITE_ESTOQUE_PADRAO = 5;
    public static final int LIMITE_ESTOQUE_MAXIMO = 1000;
    public static final int TOP_LIMIT_PADRAO = 5;
    public static final int TOP_LIMIT_MAXIMO = 50;

    private static final Locale PT_BR = Locale.of("pt", "BR");
    private static final DateTimeFormatter DATA_ARQUIVO_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final DateTimeFormatter DATA_CSV_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    @Inject
    RelatorioRepository relatorioRepository;

    @Inject
    RelatorioPdfRenderer pdfRenderer;

    private record JanelaResolvida(
            PeriodoRelatorio periodo,
            LocalDate dataInicio,
            LocalDate dataFim,
            LocalDateTime inicioAtual,
            LocalDateTime fimAtual,
            LocalDate periodoAnteriorInicio,
            LocalDate periodoAnteriorFim,
            LocalDateTime inicioAnterior,
            LocalDateTime fimAnterior,
            int limiteEstoqueBaixo,
            int topLimit,
            LocalDateTime referencia
    ) {
    }

    @Override
    public DashboardRelatorioResponseDTO gerarDashboard(
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit) {
        JanelaResolvida janela = resolverFiltros(periodoCodigo, dataInicio, dataFim, limiteEstoqueBaixo, topLimit);

        RelatorioRepository.ResumoPedidosRow atual = relatorioRepository.buscarResumoPedidos(
                janela.inicioAtual(), janela.fimAtual());
        RelatorioRepository.ResumoPedidosRow anterior = janela.inicioAnterior() != null
                ? relatorioRepository.buscarResumoPedidos(janela.inicioAnterior(), janela.fimAnterior())
                : null;
        RelatorioRepository.BacklogEnvioRow backlog = relatorioRepository.buscarBacklogEnvio();

        double faturamentoAtual = arredondar2(atual.faturamentoAprovado());
        double ticketAtual = atual.pedidosPagos() > 0 ? arredondar2(faturamentoAtual / atual.pedidosPagos()) : 0.0;
        double taxaCancelamentoAtual = atual.totalPedidos() > 0
                ? arredondar2((atual.pedidosCancelados() * 100.0) / atual.totalPedidos())
                : 0.0;

        Double faturamentoAnterior = anterior == null ? null : arredondar2(anterior.faturamentoAprovado());
        Double pedidosPagosAnterior = anterior == null ? null : (double) anterior.pedidosPagos();
        Double ticketAnterior = anterior == null
                ? null
                : (anterior.pedidosPagos() > 0 ? arredondar2(anterior.faturamentoAprovado() / anterior.pedidosPagos()) : 0.0);
        Double taxaCancelamentoAnterior = anterior == null
                ? null
                : (anterior.totalPedidos() > 0 ? arredondar2((anterior.pedidosCancelados() * 100.0) / anterior.totalPedidos()) : 0.0);

        KpisExecutivosResponseDTO kpis = new KpisExecutivosResponseDTO(
                montarKpi(faturamentoAtual, faturamentoAnterior),
                montarKpi(atual.pedidosPagos(), pedidosPagosAnterior),
                montarKpi(ticketAtual, ticketAnterior),
                montarKpi(taxaCancelamentoAtual, taxaCancelamentoAnterior),
                atual.totalPedidos(),
                atual.pedidosCancelados(),
                backlog.totalAguardandoEnvio(),
                backlog.pagosAguardandoSeparacao(),
                backlog.emSeparacao()
        );

        List<TopDroneRelatorioDTO> topDrones = relatorioRepository
                .buscarTopDrones(janela.inicioAtual(), janela.fimAtual(), janela.topLimit())
                .stream()
                .map(row -> new TopDroneRelatorioDTO(
                        row.droneId(),
                        row.droneNome(),
                        row.marcaNome(),
                        row.unidadesVendidas(),
                        arredondar2(row.receitaTotal()),
                        calcularParticipacao(row.receitaTotal(), faturamentoAtual)
                ))
                .toList();

        List<RelatorioRepository.FaturamentoMarcaRow> marcasBrutas = relatorioRepository
                .buscarFaturamentoPorMarca(janela.inicioAtual(), janela.fimAtual());
        double totalMarcas = marcasBrutas.stream().mapToDouble(RelatorioRepository.FaturamentoMarcaRow::receitaTotal).sum();
        List<FaturamentoMarcaRelatorioDTO> faturamentoPorMarca = marcasBrutas.stream()
                .map(row -> new FaturamentoMarcaRelatorioDTO(
                        row.marcaId(),
                        row.marcaNome(),
                        row.quantidadePedidos(),
                        row.unidadesVendidas(),
                        arredondar2(row.receitaTotal()),
                        calcularParticipacao(row.receitaTotal(), totalMarcas)
                ))
                .toList();

        List<AlertaEstoqueDroneDTO> alertasEstoque = relatorioRepository
                .buscarAlertasEstoque(janela.limiteEstoqueBaixo())
                .stream()
                .map(row -> new AlertaEstoqueDroneDTO(
                        row.droneId(),
                        row.droneNome(),
                        row.marcaNome(),
                        row.modeloNome(),
                        row.quantidadeDisponivel(),
                        arredondar2(row.preco()),
                        classificarNivelEstoque(row.quantidadeDisponivel())
                ))
                .toList();

        List<VendaEstadoRelatorioDTO> vendasPorEstado = agregarVendasPorEstado(
                relatorioRepository.buscarVendasPorEstado(janela.inicioAtual(), janela.fimAtual()),
                faturamentoAtual
        );

        List<PromocaoRelatorioDTO> promocoes = relatorioRepository
                .buscarPromocoesVigentesEAgendadas(janela.referencia())
                .stream()
                .map(row -> new PromocaoRelatorioDTO(
                        row.promocaoId(),
                        row.nome(),
                        row.percentualDesconto(),
                        row.dataInicio(),
                        row.dataFim(),
                        classificarSituacaoPromocao(row.dataInicio(), janela.referencia()),
                        row.dronesVinculados()
                ))
                .toList();

        FiltroRelatorioResponseDTO filtro = new FiltroRelatorioResponseDTO(
                janela.periodo().getCodigo(),
                janela.periodo().getRotulo(),
                janela.dataInicio(),
                janela.dataFim(),
                janela.periodoAnteriorInicio(),
                janela.periodoAnteriorFim(),
                janela.limiteEstoqueBaixo(),
                janela.topLimit(),
                janela.referencia()
        );

        return new DashboardRelatorioResponseDTO(
                filtro,
                kpis,
                topDrones,
                faturamentoPorMarca,
                alertasEstoque,
                vendasPorEstado,
                promocoes
        );
    }

    @Override
    public ArquivoExportacao exportarPdf(
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit) {
        DashboardRelatorioResponseDTO dashboard = gerarDashboard(
                periodoCodigo, dataInicio, dataFim, limiteEstoqueBaixo, topLimit);
        byte[] pdf = pdfRenderer.renderizarDashboardExecutivo(dashboard);
        String sufixo = dashboard.filtro().geradoEm().format(DATA_ARQUIVO_FMT);
        String nomeArquivo = "relatorio-executivo-skyline-" + dashboard.filtro().periodo().toLowerCase(Locale.ROOT)
                + "-" + sufixo + ".pdf";
        return new ArquivoExportacao(pdf, nomeArquivo, "application/pdf");
    }

    @Override
    public ArquivoExportacao exportarCsv(
            TipoRelatorioCsv tipo,
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit) {
        if (tipo == null) {
            throw new ValidationException("Tipo de relatório CSV é obrigatório", "tipo");
        }
        DashboardRelatorioResponseDTO dashboard = gerarDashboard(
                periodoCodigo, dataInicio, dataFim, limiteEstoqueBaixo, topLimit);

        StringBuilder csv = new StringBuilder();
        csv.append('\uFEFF');

        switch (tipo) {
            case TOP_DRONES -> {
                escreverLinhaCsv(csv, "Posicao", "Drone ID", "Drone", "Marca", "Unidades Vendidas", "Receita Total (BRL)", "Participacao (%)");
                List<TopDroneRelatorioDTO> itens = dashboard.topDrones();
                for (int i = 0; i < itens.size(); i++) {
                    TopDroneRelatorioDTO item = itens.get(i);
                    escreverLinhaCsv(csv,
                            String.valueOf(i + 1),
                            String.valueOf(item.droneId()),
                            item.droneNome(),
                            item.marcaNome(),
                            String.valueOf(item.unidadesVendidas()),
                            formatarDecimalCsv(item.receitaTotal()),
                            formatarDecimalCsv(item.participacaoReceitaPercentual()));
                }
            }
            case FATURAMENTO_MARCAS -> {
                escreverLinhaCsv(csv, "Marca ID", "Marca", "Pedidos", "Unidades Vendidas", "Receita Total (BRL)", "Participacao (%)");
                for (FaturamentoMarcaRelatorioDTO item : dashboard.faturamentoPorMarca()) {
                    escreverLinhaCsv(csv,
                            String.valueOf(item.marcaId()),
                            item.marcaNome(),
                            String.valueOf(item.quantidadePedidos()),
                            String.valueOf(item.unidadesVendidas()),
                            formatarDecimalCsv(item.receitaTotal()),
                            formatarDecimalCsv(item.participacaoPercentual()));
                }
            }
            case ESTOQUE_BAIXO -> {
                escreverLinhaCsv(csv, "Drone ID", "Drone", "Marca", "Modelo", "Quantidade Disponivel", "Preco (BRL)", "Nivel Alerta");
                for (AlertaEstoqueDroneDTO item : dashboard.alertasEstoque()) {
                    escreverLinhaCsv(csv,
                            String.valueOf(item.droneId()),
                            item.droneNome(),
                            item.marcaNome(),
                            item.modeloNome(),
                            String.valueOf(item.quantidadeDisponivel()),
                            formatarDecimalCsv(item.preco()),
                            item.nivelAlerta());
                }
            }
            case VENDAS_ESTADOS -> {
                escreverLinhaCsv(csv, "Estado (UF)", "Pedidos Pagos", "Receita Total (BRL)", "Ticket Medio (BRL)", "Participacao (%)");
                for (VendaEstadoRelatorioDTO item : dashboard.vendasPorEstado()) {
                    escreverLinhaCsv(csv,
                            item.estado(),
                            String.valueOf(item.quantidadePedidos()),
                            formatarDecimalCsv(item.receitaTotal()),
                            formatarDecimalCsv(item.ticketMedio()),
                            formatarDecimalCsv(item.participacaoPercentual()));
                }
            }
            case PROMOCOES -> {
                escreverLinhaCsv(csv, "Promocao ID", "Nome", "Desconto (%)", "Inicio", "Fim", "Situacao", "Drones Vinculados");
                for (PromocaoRelatorioDTO item : dashboard.promocoes()) {
                    escreverLinhaCsv(csv,
                            String.valueOf(item.promocaoId()),
                            item.nome(),
                            formatarDecimalCsv(item.percentualDesconto() == null ? 0.0 : item.percentualDesconto().doubleValue()),
                            item.dataInicio() == null ? "" : item.dataInicio().format(DATA_CSV_FMT),
                            item.dataFim() == null ? "" : item.dataFim().format(DATA_CSV_FMT),
                            item.situacao(),
                            String.valueOf(item.dronesVinculados()));
                }
            }
        }

        String sufixo = dashboard.filtro().geradoEm().format(DATA_ARQUIVO_FMT);
        String nomeArquivo = "relatorio-" + tipo.getSlug() + "-"
                + dashboard.filtro().periodo().toLowerCase(Locale.ROOT) + "-" + sufixo + ".csv";

        return new ArquivoExportacao(
                csv.toString().getBytes(StandardCharsets.UTF_8),
                nomeArquivo,
                "text/csv; charset=UTF-8"
        );
    }

    private JanelaResolvida resolverFiltros(
            String periodoCodigo,
            LocalDate dataInicio,
            LocalDate dataFim,
            Integer limiteEstoqueBaixo,
            Integer topLimit) {
        int limiteEstoque = limiteEstoqueBaixo == null ? LIMITE_ESTOQUE_PADRAO : limiteEstoqueBaixo;
        if (limiteEstoque < 0 || limiteEstoque > LIMITE_ESTOQUE_MAXIMO) {
            throw new ValidationException(
                    "O limite de estoque baixo deve estar entre 0 e " + LIMITE_ESTOQUE_MAXIMO,
                    "limiteEstoqueBaixo");
        }

        int top = topLimit == null ? TOP_LIMIT_PADRAO : topLimit;
        if (top < 1 || top > TOP_LIMIT_MAXIMO) {
            throw new ValidationException(
                    "O limite de ranking deve estar entre 1 e " + TOP_LIMIT_MAXIMO,
                    "topLimit");
        }

        LocalDateTime agora = LocalDateTime.now();
        LocalDate hoje = agora.toLocalDate();

        PeriodoRelatorio periodo;
        if (dataInicio != null || dataFim != null) {
            if (dataInicio == null || dataFim == null) {
                throw new ValidationException(
                        "Informe dataInicio e dataFim para filtrar por período personalizado",
                        "dataInicio");
            }
            if (dataInicio.isAfter(dataFim)) {
                throw new ValidationException(
                        "A data inicial não pode ser posterior à data final",
                        "dataInicio");
            }
            periodo = PeriodoRelatorio.PERSONALIZADO;
        } else {
            periodo = PeriodoRelatorio.fromCodigo(periodoCodigo);
            if (periodo == PeriodoRelatorio.PERSONALIZADO) {
                throw new ValidationException(
                        "Informe dataInicio e dataFim para o período personalizado",
                        "dataInicio");
            }
        }

        if (periodo == PeriodoRelatorio.TODO_PERIODO) {
            return new JanelaResolvida(
                    periodo,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    limiteEstoque,
                    top,
                    agora
            );
        }

        LocalDate inicioResolvido;
        LocalDate fimResolvido;
        if (periodo == PeriodoRelatorio.PERSONALIZADO) {
            inicioResolvido = dataInicio;
            fimResolvido = dataFim;
        } else {
            int dias = periodo.getDias();
            fimResolvido = hoje;
            inicioResolvido = hoje.minusDays(dias - 1L);
        }

        long duracaoDias = ChronoUnit.DAYS.between(inicioResolvido, fimResolvido) + 1L;
        LocalDate anteriorFim = inicioResolvido.minusDays(1L);
        LocalDate anteriorInicio = anteriorFim.minusDays(duracaoDias - 1L);

        return new JanelaResolvida(
                periodo,
                inicioResolvido,
                fimResolvido,
                inicioResolvido.atStartOfDay(),
                fimResolvido.atTime(LocalTime.MAX),
                anteriorInicio,
                anteriorFim,
                anteriorInicio.atStartOfDay(),
                anteriorFim.atTime(LocalTime.MAX),
                limiteEstoque,
                top,
                agora
        );
    }

    private KpiMetricDTO montarKpi(double atual, Double anterior) {
        if (anterior == null) {
            return new KpiMetricDTO(arredondar2(atual), null, null);
        }
        Double variacao;
        if (anterior == 0.0) {
            variacao = atual == 0.0 ? 0.0 : null;
        } else {
            variacao = arredondar2(((atual - anterior) / anterior) * 100.0);
        }
        return new KpiMetricDTO(arredondar2(atual), arredondar2(anterior), variacao);
    }

    private List<VendaEstadoRelatorioDTO> agregarVendasPorEstado(
            List<RelatorioRepository.VendaEstadoRow> linhas,
            double receitaBase) {
        Map<String, long[]> contagens = new LinkedHashMap<>();
        Map<String, double[]> receitas = new LinkedHashMap<>();

        for (RelatorioRepository.VendaEstadoRow linha : linhas) {
            String uf = normalizarEstado(linha.estadoEntrega());
            contagens.computeIfAbsent(uf, k -> new long[1])[0] += linha.quantidadePedidos();
            receitas.computeIfAbsent(uf, k -> new double[1])[0] += linha.receitaTotal();
        }

        List<VendaEstadoRelatorioDTO> resultado = new ArrayList<>(contagens.size());
        for (String uf : contagens.keySet()) {
            long qtd = contagens.get(uf)[0];
            double receita = arredondar2(receitas.get(uf)[0]);
            double ticket = qtd > 0 ? arredondar2(receita / qtd) : 0.0;
            resultado.add(new VendaEstadoRelatorioDTO(
                    uf,
                    qtd,
                    receita,
                    ticket,
                    calcularParticipacao(receita, receitaBase)
            ));
        }

        resultado.sort(Comparator.comparingDouble(VendaEstadoRelatorioDTO::receitaTotal).reversed()
                .thenComparing(VendaEstadoRelatorioDTO::estado));
        return resultado;
    }

    private String normalizarEstado(String estado) {
        if (estado == null || estado.isBlank()) {
            return "N/I";
        }
        return estado.trim().toUpperCase(Locale.ROOT);
    }

    private String classificarNivelEstoque(int quantidade) {
        if (quantidade <= 0) {
            return "ESGOTADO";
        }
        if (quantidade <= 2) {
            return "CRITICO";
        }
        return "BAIXO";
    }

    private String classificarSituacaoPromocao(LocalDateTime dataInicio, LocalDateTime referencia) {
        if (dataInicio != null && dataInicio.isAfter(referencia)) {
            return "AGENDADA";
        }
        return "VIGENTE";
    }

    private double calcularParticipacao(double parte, double total) {
        if (total <= 0.0 || parte <= 0.0) {
            return 0.0;
        }
        return arredondar2((parte * 100.0) / total);
    }

    private double arredondar2(double valor) {
        if (!Double.isFinite(valor)) {
            return 0.0;
        }
        return BigDecimal.valueOf(valor).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private String formatarDecimalCsv(double valor) {
        return String.format(PT_BR, "%.2f", arredondar2(valor));
    }

    private void escreverLinhaCsv(StringBuilder sb, String... colunas) {
        for (int i = 0; i < colunas.length; i++) {
            if (i > 0) {
                sb.append(';');
            }
            sb.append(escaparCelulaCsv(colunas[i]));
        }
        sb.append("\r\n");
    }

    private String escaparCelulaCsv(String valor) {
        String texto = valor == null ? "" : valor;
        if (!texto.isEmpty()) {
            char primeiro = texto.charAt(0);
            if (primeiro == '=' || primeiro == '+' || primeiro == '-' || primeiro == '@' || primeiro == '\t' || primeiro == '\r') {
                texto = "'" + texto;
            }
        }
        boolean precisaAspas = texto.contains(";") || texto.contains("\"") || texto.contains("\n") || texto.contains("\r");
        if (!precisaAspas) {
            return texto;
        }
        return "\"" + texto.replace("\"", "\"\"") + "\"";
    }
}
