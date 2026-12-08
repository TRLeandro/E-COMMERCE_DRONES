import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { DashboardRelatorioResponse } from '../../../../core/models/relatorios/DashboardRelatorio';
import { RelatorioAdminService } from '../../../../core/services/RelatorioAdminService';
import { AdminDashboard } from './admin-dashboard';

function criarDashboardMock(
  parcial: Partial<DashboardRelatorioResponse> = {},
): DashboardRelatorioResponse {
  return {
    filtro: {
      periodo: '30D',
      periodoRotulo: 'Últimos 30 dias',
      dataInicio: '2026-11-06',
      dataFim: '2026-12-05',
      periodoAnteriorInicio: '2026-10-07',
      periodoAnteriorFim: '2026-11-05',
      limiteEstoqueBaixo: 5,
      topLimit: 5,
      geradoEm: '2026-12-05T18:00:00',
    },
    kpis: {
      faturamentoAprovado: { valorAtual: 83617.35, valorAnterior: 33447.3, variacaoPercentual: 150 },
      pedidosPagos: { valorAtual: 5, valorAnterior: 2, variacaoPercentual: 150 },
      ticketMedio: { valorAtual: 16723.47, valorAnterior: 16723.65, variacaoPercentual: 0 },
      taxaCancelamento: { valorAtual: 16.7, valorAnterior: 33.3, variacaoPercentual: -49.8 },
      totalPedidosPeriodo: 6,
      pedidosCanceladosPeriodo: 1,
      pedidosAguardandoEnvio: 4,
      pedidosPagosAguardandoSeparacao: 3,
      pedidosEmSeparacao: 1,
    },
    topDrones: [
      {
        droneId: 8,
        droneNome: 'DJI Matrice 30',
        marcaNome: 'DJI',
        unidadesVendidas: 1,
        receitaTotal: 32999,
        participacaoReceitaPercentual: 39.5,
      },
    ],
    faturamentoPorMarca: [
      {
        marcaId: 1,
        marcaNome: 'DJI',
        quantidadePedidos: 4,
        unidadesVendidas: 5,
        receitaTotal: 74595.2,
        participacaoPercentual: 89.2,
      },
    ],
    alertasEstoque: [
      {
        droneId: 8,
        droneNome: 'DJI Matrice 30',
        marcaNome: 'DJI',
        modeloNome: 'Matrice 30',
        quantidadeDisponivel: 0,
        preco: 32999,
        nivelAlerta: 'ESGOTADO',
      },
      {
        droneId: 4,
        droneNome: 'Drone DJI Mavic 3 Pro',
        marcaNome: 'DJI',
        modeloNome: 'Mavic 3 Pro Cine',
        quantidadeDisponivel: 4,
        preco: 18999,
        nivelAlerta: 'BAIXO',
      },
    ],
    vendasPorEstado: [
      {
        estado: 'SP',
        quantidadePedidos: 1,
        receitaTotal: 32999,
        ticketMedio: 32999,
        participacaoPercentual: 39.5,
      },
    ],
    promocoes: [
      {
        promocaoId: 1,
        nome: 'Semana do Consumidor',
        percentualDesconto: 10,
        dataInicio: '2026-01-01T00:00:00',
        dataFim: '2026-12-31T23:59:59',
        situacao: 'VIGENTE',
        dronesVinculados: 1,
      },
      {
        promocaoId: 3,
        nome: 'Operação Céu Aberto',
        percentualDesconto: 12,
        dataInicio: '2026-12-12T00:00:00',
        dataFim: '2027-01-12T00:00:00',
        situacao: 'AGENDADA',
        dronesVinculados: 0,
      },
    ],
    ...parcial,
  };
}

describe('AdminDashboard', () => {
  let fixture: ComponentFixture<AdminDashboard>;
  let component: AdminDashboard;
  let relatorioService: {
    obterDashboard: ReturnType<typeof vi.fn>;
    exportarPdf: ReturnType<typeof vi.fn>;
    exportarCsv: ReturnType<typeof vi.fn>;
    extrairNomeArquivo: ReturnType<typeof vi.fn>;
  };

  async function montarComponente() {
    await TestBed.configureTestingModule({
      imports: [AdminDashboard],
      providers: [
        provideRouter([]),
        { provide: RelatorioAdminService, useValue: relatorioService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminDashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    relatorioService = {
      obterDashboard: vi.fn(() => of(criarDashboardMock())),
      exportarPdf: vi.fn(() =>
        of(
          new HttpResponse({
            body: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
            headers: new HttpHeaders({
              'Content-Disposition': 'attachment; filename="relatorio-executivo.pdf"',
            }),
          }),
        ),
      ),
      exportarCsv: vi.fn(() =>
        of(
          new HttpResponse({
            body: new Blob(['\uFEFFColuna\nValor'], { type: 'text/csv; charset=UTF-8' }),
            headers: new HttpHeaders({
              'Content-Disposition': 'attachment; filename="relatorio.csv"',
            }),
          }),
        ),
      ),
      extrairNomeArquivo: vi.fn((_, fallback: string) => fallback),
    };
  });

  it('renderiza KPIs, blocos de relatório e links de drill-down no carregamento inicial', async () => {
    await montarComponente();

    expect(relatorioService.obterDashboard).toHaveBeenCalledWith({
      periodo: '30D',
      limiteEstoqueBaixo: 5,
      topLimit: 5,
    });

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Faturamento aprovado');
    expect(texto).toContain('DJI Matrice 30');
    expect(texto).toContain('Esgotado');
    expect(texto).toContain('SP');
    expect(texto).toContain('Semana do Consumidor');
    expect(texto).toContain('Operação Céu Aberto');

    const linkPedidos = fixture.nativeElement.querySelector(
      'a[href*="/admin/pedidos"]',
    ) as HTMLAnchorElement | null;
    expect(linkPedidos?.getAttribute('href')).toContain('status=PAGO');

    const linkRepor = fixture.nativeElement.querySelector(
      'a[href="/admin/drones/8/edit"]',
    ) as HTMLAnchorElement | null;
    expect(linkRepor).toBeTruthy();

    const linkPromo = fixture.nativeElement.querySelector(
      'a[href="/admin/promocoes/1/edit"]',
    ) as HTMLAnchorElement | null;
    expect(linkPromo).toBeTruthy();
  });

  it('exibe skeletons enquanto aguarda resposta inicial da API', async () => {
    const pendente$ = new Subject<DashboardRelatorioResponse>();
    relatorioService.obterDashboard.mockReturnValue(pendente$.asObservable());

    await montarComponente();

    expect(component.carregando()).toBe(true);
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeTruthy();

    pendente$.next(criarDashboardMock());
    pendente$.complete();
    fixture.detectChanges();

    expect(component.carregando()).toBe(false);
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('exibe alerta de erro e permite tentar novamente quando a API falha', async () => {
    relatorioService.obterDashboard.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { detail: 'Falha ao consultar relatórios.' },
          }),
      ),
    );

    await montarComponente();

    const alerta = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement | null;
    expect(alerta?.textContent).toContain('Falha ao consultar relatórios.');

    relatorioService.obterDashboard.mockReturnValueOnce(of(criarDashboardMock()));
    component.carregarDashboard();
    fixture.detectChanges();

    expect(component.erro()).toBe('');
    expect(component.dados()).toBeTruthy();
  });

  it('renderiza estados vazios amigáveis quando não há vendas, alertas nem promoções', async () => {
    relatorioService.obterDashboard.mockReturnValue(
      of(
        criarDashboardMock({
          topDrones: [],
          faturamentoPorMarca: [],
          alertasEstoque: [],
          vendasPorEstado: [],
          promocoes: [],
        }),
      ),
    );

    await montarComponente();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Sem vendas aprovadas neste período');
    expect(texto).toContain('Estoque saudável');
    expect(texto).toContain('Nenhuma venda registrada por estado');
    expect(texto).toContain('Nenhuma promoção vigente ou agendada');
  });

  it('altera preset de período, valida datas personalizadas e aplica limite de estoque', async () => {
    await montarComponente();

    component.selecionarPreset('7D');
    expect(relatorioService.obterDashboard).toHaveBeenLastCalledWith({
      periodo: '7D',
      limiteEstoqueBaixo: 5,
      topLimit: 5,
    });

    component.dataInicio.set('2026-06-15');
    component.dataFim.set('2026-06-01');
    component.aplicarPeriodoPersonalizado();
    expect(component.erroFiltro()).toContain('não pode ser posterior');

    component.dataInicio.set('2026-06-01');
    component.dataFim.set('2026-06-15');
    component.aplicarPeriodoPersonalizado();
    expect(relatorioService.obterDashboard).toHaveBeenLastCalledWith({
      periodo: 'CUSTOM',
      dataInicio: '2026-06-01',
      dataFim: '2026-06-15',
      limiteEstoqueBaixo: 5,
      topLimit: 5,
    });

    component.limiteEstoqueBaixo.set(10);
    component.aplicarLimiteEstoque();
    expect(relatorioService.obterDashboard).toHaveBeenLastCalledWith({
      periodo: 'CUSTOM',
      dataInicio: '2026-06-01',
      dataFim: '2026-06-15',
      limiteEstoqueBaixo: 10,
      topLimit: 5,
    });
  });

  it('aciona exportações de PDF e CSV enviando os filtros ativos', async () => {
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await montarComponente();

    component.baixarPdf();
    expect(relatorioService.exportarPdf).toHaveBeenCalledWith({
      periodo: '30D',
      limiteEstoqueBaixo: 5,
      topLimit: 5,
    });

    component.baixarCsv('vendas-estados');
    expect(relatorioService.exportarCsv).toHaveBeenCalledWith('vendas-estados', {
      periodo: '30D',
      limiteEstoqueBaixo: 5,
      topLimit: 5,
    });

    expect(createUrlSpy).toHaveBeenCalledTimes(2);
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(revokeUrlSpy).toHaveBeenCalledTimes(2);

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
