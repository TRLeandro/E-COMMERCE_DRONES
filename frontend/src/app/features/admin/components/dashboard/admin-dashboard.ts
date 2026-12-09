import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import type { ChartConfiguration } from 'chart.js';
import {
  AlertaEstoqueDrone,
  DashboardRelatorioResponse,
  KpiMetric,
  NivelAlertaEstoque,
  PeriodoRelatorioCodigo,
  RelatorioDashboardParams,
  TipoRelatorioCsvSlug,
} from '../../../../core/models/relatorios/DashboardRelatorio';
import { RelatorioAdminService } from '../../../../core/services/RelatorioAdminService';
import { ThemeService } from '../../../../core/services/ThemeService';
import { MoedaBrlPipe } from '../../../../shared/pipes/moeda-brl.pipe';
import { extrairMensagemErroApi } from '../../../../shared/utils/pedido-helpers';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';
import { ChartCanvasComponent } from './chart-canvas/chart-canvas';

interface PresetPeriodoOption {
  codigo: Exclude<PeriodoRelatorioCodigo, 'CUSTOM'>;
  rotulo: string;
}

const PALETA_MARCAS = ['#17211b', '#3f6a1e', '#8cc63f', '#e0a526', '#5e6b62', '#2e5114'];
const PALETA_MARCAS_DARK = ['#b7ee75', '#8cc63f', '#f0b93e', '#5ea33a', '#95a79b', '#d4f6a7'];

const FORMATADOR_BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    AdminPageHeader,
    ChartCanvasComponent,
    DatePipe,
    DecimalPipe,
    FormsModule,
    MatIconModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MoedaBrlPipe,
    RouterLink,
  ],
  templateUrl: './admin-dashboard.html',
})
export class AdminDashboard implements OnInit {
  private readonly relatorioService = inject(RelatorioAdminService);
  private readonly themeService = inject(ThemeService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly presets: PresetPeriodoOption[] = [
    { codigo: '7D', rotulo: '7 dias' },
    { codigo: '30D', rotulo: '30 dias' },
    { codigo: '90D', rotulo: '90 dias' },
    { codigo: '12M', rotulo: '12 meses' },
    { codigo: 'ALL', rotulo: 'Todo o período' },
  ];

  readonly periodoSelecionado = signal<PeriodoRelatorioCodigo>('30D');
  readonly dataInicio = signal('');
  readonly dataFim = signal('');
  readonly limiteEstoqueBaixo = signal(5);
  readonly erroFiltro = signal('');

  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly dados = signal<DashboardRelatorioResponse | null>(null);

  readonly exportandoPdf = signal(false);
  readonly exportandoCsv = signal<TipoRelatorioCsvSlug | null>(null);

  readonly intervaloResumo = computed(() => {
    const filtro = this.dados()?.filtro;
    if (!filtro) {
      return '';
    }
    if (!filtro.dataInicio || !filtro.dataFim) {
      return 'Todo o histórico registrado';
    }
    return `${this.formatarDataIso(filtro.dataInicio)} a ${this.formatarDataIso(filtro.dataFim)}`;
  });

  readonly comparativoResumo = computed(() => {
    const filtro = this.dados()?.filtro;
    if (!filtro?.periodoAnteriorInicio || !filtro.periodoAnteriorFim) {
      return null;
    }
    return `Comparado a ${this.formatarDataIso(filtro.periodoAnteriorInicio)} – ${this.formatarDataIso(filtro.periodoAnteriorFim)}`;
  });

  readonly chartTopDrones = computed<ChartConfiguration<'bar'> | null>(() => {
    const itens = this.dados()?.topDrones ?? [];
    if (itens.length === 0) {
      return null;
    }
    const escuro = this.themeService.isDark();
    const corDestaque = escuro ? '#b7ee75' : '#17211b';
    const corSecundaria = escuro ? '#8cc63f' : '#3f6a1e';
    const corHover = escuro ? '#d4f6a7' : '#8cc63f';
    const corGrade = escuro ? 'rgb(238 243 234 / 0.08)' : '#edf0ed';
    const corTickX = escuro ? '#95a79b' : '#5e6b62';
    const corTickY = escuro ? '#eef3ea' : '#17211b';

    return {
      type: 'bar',
      data: {
        labels: itens.map((item) => this.truncarTexto(item.droneNome, 24)),
        datasets: [
          {
            label: 'Receita (R$)',
            data: itens.map((item) => item.receitaTotal),
            backgroundColor: itens.map((_, idx) => (idx === 0 ? corDestaque : corSecundaria)),
            hoverBackgroundColor: corHover,
            borderRadius: 8,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const item = itens[ctx.dataIndex];
                const un = item.unidadesVendidas === 1 ? 'unidade' : 'unidades';
                return ` ${FORMATADOR_BRL.format(item.receitaTotal)} · ${item.unidadesVendidas} ${un}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { color: corGrade },
            ticks: {
              color: corTickX,
              callback: (val) => this.formatarMoedaCompacta(Number(val)),
            },
          },
          y: {
            grid: { display: false },
            ticks: { color: corTickY, font: { size: 12, weight: 600 } },
          },
        },
      },
    };
  });

  readonly chartMarcas = computed<ChartConfiguration<'doughnut'> | null>(() => {
    const itens = this.dados()?.faturamentoPorMarca ?? [];
    if (itens.length === 0) {
      return null;
    }
    const escuro = this.themeService.isDark();
    const paleta = escuro ? PALETA_MARCAS_DARK : PALETA_MARCAS;
    return {
      type: 'doughnut',
      data: {
        labels: itens.map((item) => item.marcaNome),
        datasets: [
          {
            data: itens.map((item) => item.receitaTotal),
            backgroundColor: itens.map((_, idx) => paleta[idx % paleta.length]),
            borderColor: escuro ? '#141e18' : '#ffffff',
            borderWidth: 2,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: escuro ? '#eef3ea' : '#17211b',
              usePointStyle: true,
              boxWidth: 10,
              padding: 14,
            },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const item = itens[ctx.dataIndex];
                return ` ${item.marcaNome}: ${FORMATADOR_BRL.format(item.receitaTotal)} (${item.participacaoPercentual.toFixed(1).replace('.', ',')}%)`;
              },
            },
          },
        },
      },
    };
  });

  readonly chartEstados = computed<ChartConfiguration<'bar'> | null>(() => {
    const itens = this.dados()?.vendasPorEstado ?? [];
    if (itens.length === 0) {
      return null;
    }
    const escuro = this.themeService.isDark();
    return {
      type: 'bar',
      data: {
        labels: itens.map((item) => item.estado),
        datasets: [
          {
            label: 'Receita por UF (R$)',
            data: itens.map((item) => item.receitaTotal),
            backgroundColor: escuro ? '#8cc63f' : '#3f6a1e',
            hoverBackgroundColor: escuro ? '#b7ee75' : '#8cc63f',
            borderRadius: 8,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const item = itens[ctx.dataIndex];
                const ped = item.quantidadePedidos === 1 ? 'pedido' : 'pedidos';
                return ` ${FORMATADOR_BRL.format(item.receitaTotal)} · ${item.quantidadePedidos} ${ped}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { color: escuro ? 'rgb(238 243 234 / 0.08)' : '#edf0ed' },
            ticks: {
              color: escuro ? '#95a79b' : '#5e6b62',
              callback: (val) => this.formatarMoedaCompacta(Number(val)),
            },
          },
          y: {
            grid: { display: false },
            ticks: { color: escuro ? '#eef3ea' : '#17211b', font: { size: 12, weight: 700 } },
          },
        },
      },
    };
  });

  ngOnInit(): void {
    this.carregarDashboard();
  }

  selecionarPreset(codigo: Exclude<PeriodoRelatorioCodigo, 'CUSTOM'>): void {
    this.erroFiltro.set('');
    this.periodoSelecionado.set(codigo);
    this.dataInicio.set('');
    this.dataFim.set('');
    this.carregarDashboard();
  }

  aplicarPeriodoPersonalizado(): void {
    const inicio = this.dataInicio().trim();
    const fim = this.dataFim().trim();
    if (!inicio || !fim) {
      this.erroFiltro.set('Informe a data inicial e a data final para filtrar por período personalizado.');
      return;
    }
    if (inicio > fim) {
      this.erroFiltro.set('A data inicial não pode ser posterior à data final.');
      return;
    }
    this.erroFiltro.set('');
    this.periodoSelecionado.set('CUSTOM');
    this.carregarDashboard();
  }

  aplicarLimiteEstoque(): void {
    const limite = Number(this.limiteEstoqueBaixo());
    if (!Number.isInteger(limite) || limite < 0 || limite > 1000) {
      this.erroFiltro.set('O limite de estoque baixo deve ser um número inteiro entre 0 e 1000.');
      return;
    }
    this.erroFiltro.set('');
    this.carregarDashboard();
  }

  atualizarLimiteEstoqueInput(valor: string): void {
    const parsed = Number.parseInt(valor, 10);
    this.limiteEstoqueBaixo.set(Number.isNaN(parsed) ? 0 : parsed);
  }

  carregarDashboard(): void {
    this.carregando.set(true);
    this.erro.set('');

    this.relatorioService
      .obterDashboard(this.montarFiltrosAtuais())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.dados.set(resposta);
          this.carregando.set(false);
        },
        error: (err: unknown) => {
          this.erro.set(extrairMensagemErroApi(err, 'Não foi possível carregar os relatórios do dashboard.'));
          this.carregando.set(false);
        },
      });
  }

  baixarPdf(): void {
    if (this.exportandoPdf()) {
      return;
    }
    this.exportandoPdf.set(true);
    const filtros = this.montarFiltrosAtuais();

    this.relatorioService
      .exportarPdf(filtros)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.exportandoPdf.set(false);
          this.salvarBlob(resposta, 'relatorio-executivo-skyline.pdf');
          this.snackBar.open('Relatório executivo em PDF gerado com sucesso.', 'Fechar', {
            duration: 3500,
          });
        },
        error: (err: unknown) => {
          this.exportandoPdf.set(false);
          this.snackBar.open(
            extrairMensagemErroApi(err, 'Não foi possível gerar o PDF do relatório.'),
            'Fechar',
            { duration: 4500 },
          );
        },
      });
  }

  baixarCsv(tipo: TipoRelatorioCsvSlug): void {
    if (this.exportandoCsv() === tipo) {
      return;
    }
    this.exportandoCsv.set(tipo);
    const filtros = this.montarFiltrosAtuais();

    this.relatorioService
      .exportarCsv(tipo, filtros)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.exportandoCsv.set(null);
          this.salvarBlob(resposta, `relatorio-${tipo}.csv`);
          this.snackBar.open('Arquivo CSV exportado com sucesso.', 'Fechar', {
            duration: 3000,
          });
        },
        error: (err: unknown) => {
          this.exportandoCsv.set(null);
          this.snackBar.open(
            extrairMensagemErroApi(err, 'Não foi possível exportar o arquivo CSV.'),
            'Fechar',
            { duration: 4500 },
          );
        },
      });
  }

  textoVariacao(metric: KpiMetric): string {
    if (metric.valorAnterior === null) {
      return 'Sem comparativo';
    }
    if (metric.variacaoPercentual === null) {
      return metric.valorAtual > 0 ? 'Novo no período' : 'Estável (0,0%)';
    }
    const sinal = metric.variacaoPercentual > 0 ? '+' : '';
    return `${sinal}${metric.variacaoPercentual.toFixed(1).replace('.', ',')}% vs. anterior`;
  }

  classeVariacao(metric: KpiMetric, menorEMelhor = false): string {
    if (metric.valorAnterior === null) {
      return 'bg-mist text-subtle';
    }
    if (metric.variacaoPercentual === null) {
      return metric.valorAtual > 0
        ? menorEMelhor
          ? 'bg-danger-soft text-danger'
          : 'bg-mist-green text-leaf-deep'
        : 'bg-mist text-subtle';
    }
    if (metric.variacaoPercentual === 0) {
      return 'bg-mist text-subtle';
    }
    const positivo = menorEMelhor
      ? metric.variacaoPercentual < 0
      : metric.variacaoPercentual > 0;
    return positivo ? 'bg-mist-green text-leaf-deep' : 'bg-danger-soft text-danger';
  }

  rotuloNivelEstoque(nivel: NivelAlertaEstoque): string {
    switch (nivel) {
      case 'ESGOTADO':
        return 'Esgotado';
      case 'CRITICO':
        return 'Crítico';
      default:
        return 'Baixo';
    }
  }

  classeBadgeEstoque(alerta: AlertaEstoqueDrone): string {
    switch (alerta.nivelAlerta) {
      case 'ESGOTADO':
        return 'bg-danger-soft text-danger border border-danger-border';
      case 'CRITICO':
        return 'bg-amber-soft text-amber-ink border border-amber/40';
      default:
        return 'bg-mist text-ink-soft border border-line-strong';
    }
  }

  corMarca(indice: number): string {
    return PALETA_MARCAS[indice % PALETA_MARCAS.length];
  }

  private montarFiltrosAtuais(): RelatorioDashboardParams {
    const periodo = this.periodoSelecionado();
    const params: RelatorioDashboardParams = {
      periodo,
      limiteEstoqueBaixo: this.limiteEstoqueBaixo(),
      topLimit: 5,
    };
    if (periodo === 'CUSTOM' && this.dataInicio() && this.dataFim()) {
      params.dataInicio = this.dataInicio();
      params.dataFim = this.dataFim();
    }
    return params;
  }

  private salvarBlob(resposta: HttpResponse<Blob>, fallbackNome: string): void {
    const blob = resposta.body;
    if (!blob) {
      return;
    }
    const nome = this.relatorioService.extrairNomeArquivo(resposta, fallbackNome);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.click();
    URL.revokeObjectURL(url);
  }

  private formatarDataIso(dataIso: string): string {
    const partes = dataIso.split('-');
    if (partes.length !== 3) {
      return dataIso;
    }
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  private formatarMoedaCompacta(valor: number): string {
    if (valor >= 1000) {
      return `R$ ${(valor / 1000).toFixed(0)}k`;
    }
    return `R$ ${valor}`;
  }

  private truncarTexto(texto: string, max: number): string {
    return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
  }
}
