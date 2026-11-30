import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PagamentoResumo, PedidoDetalhe } from '../../../../core/models/checkout/Checkout';
import { PagedResponse } from '../../../../core/models/PagedResponse';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { MeusPedidos } from './meus-pedidos';

describe('MeusPedidos', () => {
  let fixture: ComponentFixture<MeusPedidos>;
  let pedidoApi: {
    listarMeusPedidos: ReturnType<typeof vi.fn>;
    obterPagamentoAtual: ReturnType<typeof vi.fn>;
    sincronizarPagamento: ReturnType<typeof vi.fn>;
    retentarPagamento: ReturnType<typeof vi.fn>;
    cancelarPedido: ReturnType<typeof vi.fn>;
  };
  let dialogMock: { open: ReturnType<typeof vi.fn> };
  let snackBarMock: { open: ReturnType<typeof vi.fn> };

  const criarPedido = (overrides: Partial<PedidoDetalhe> = {}): PedidoDetalhe => ({
    id: 10,
    dataPedido: '2026-11-30T15:00:00',
    valorTotal: 6499,
    statusPedido: 'PENDENTE',
    usuarioId: 2,
    itens: [{ id: 1, droneId: 1, quantidade: 1, precoUnitario: 6499, subtotal: 6499 }],
    rua: 'Quadra 104 Sul',
    bairro: 'Plano Diretor',
    cidade: 'Palmas',
    estado: 'TO',
    cep: '77020-018',
    expiraEm: '2026-12-01T15:00:00',
    codigoRastreio: null,
    enviadoEm: null,
    entregueEm: null,
    ultimoPagamento: {
      id: 20,
      metodo: 'PIX',
      valor: 6499,
      statusPagamento: 'PENDENTE',
      invoiceUrl: 'https://sandbox.asaas.com/i/pay_20',
      pixQrCodeBase64: null,
      pixCopiaECola: '000201PIXTESTE',
      pixExpiracao: '2026-12-01T15:00:00',
      motivoRecusa: null,
      criadoEm: '2026-11-30T15:00:00',
      pagoEm: null,
    },
    pagamentos: [],
    ...overrides,
  });

  async function montar(resposta: PagedResponse<PedidoDetalhe>): Promise<HTMLElement> {
    pedidoApi.listarMeusPedidos.mockReturnValue(of(resposta));

    await TestBed.configureTestingModule({
      imports: [MeusPedidos],
      providers: [
        provideRouter([]),
        { provide: PedidoApiService, useValue: pedidoApi },
      ],
    })
      .overrideComponent(MeusPedidos, {
        set: {
          providers: [
            { provide: MatDialog, useValue: dialogMock },
            { provide: MatSnackBar, useValue: snackBarMock },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(MeusPedidos);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    pedidoApi = {
      listarMeusPedidos: vi.fn(),
      obterPagamentoAtual: vi.fn(),
      sincronizarPagamento: vi.fn(),
      retentarPagamento: vi.fn(),
      cancelarPedido: vi.fn(),
    };
    dialogMock = {
      open: vi.fn(() => ({ afterClosed: () => of(true) })),
    };
    snackBarMock = { open: vi.fn() };
  });

  it('renders empty state when there are no orders', async () => {
    const el = await montar({ items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 });
    expect(el.textContent).toContain('Você ainda não fez pedidos');
    expect(el.querySelector('a[routerLink="/home"]')).toBeTruthy();
  });

  it('renders error banner when listing fails', async () => {
    await TestBed.configureTestingModule({
      imports: [MeusPedidos],
      providers: [provideRouter([]), { provide: PedidoApiService, useValue: pedidoApi }],
    }).compileComponents();
    pedidoApi.listarMeusPedidos.mockReturnValue(throwError(() => new Error('Network')));

    fixture = TestBed.createComponent(MeusPedidos);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Não foi possível carregar seus pedidos.');
  });

  it('allows retrying payment when refused within 24h window and synchronizing payment status', async () => {
    const recusado = criarPedido({
      ultimoPagamento: {
        id: 21,
        metodo: 'CARTAO',
        valor: 6499,
        statusPagamento: 'RECUSADO',
        invoiceUrl: null,
        pixQrCodeBase64: null,
        pixCopiaECola: null,
        pixExpiracao: null,
        motivoRecusa: 'Saldo insuficiente',
        criadoEm: '2026-11-30T15:00:00',
        pagoEm: null,
      },
    });
    const novaTentativa: PagamentoResumo = {
      id: 22,
      metodo: 'PIX',
      valor: 6499,
      statusPagamento: 'PROCESSANDO',
      invoiceUrl: null,
      pixQrCodeBase64: null,
      pixCopiaECola: null,
      pixExpiracao: null,
      motivoRecusa: null,
      criadoEm: '2026-11-30T15:05:00',
      pagoEm: null,
    };
    pedidoApi.retentarPagamento.mockReturnValue(of(novaTentativa));

    const el = await montar({ items: [recusado], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });
    expect(el.textContent).toContain('Saldo insuficiente');

    const retryPixBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.includes('Retentar via PIX')) as HTMLButtonElement;
    retryPixBtn.click();
    fixture.detectChanges();

    expect(pedidoApi.retentarPagamento).toHaveBeenCalledWith(10, 'PIX');
    expect(el.textContent).toContain('Cobrança em geração no Asaas');
  });

  it('cancels eligible order after confirmation dialog and hides cancel button for ENVIADO', async () => {
    const pendente = criarPedido({ id: 10, statusPedido: 'PENDENTE' });
    const enviado = criarPedido({ id: 11, statusPedido: 'ENVIADO', codigoRastreio: 'BR123SKY', ultimoPagamento: null });
    pedidoApi.cancelarPedido.mockReturnValue(of(criarPedido({ id: 10, statusPedido: 'CANCELADO' })));

    const el = await montar({ items: [pendente, enviado], page: 0, pageSize: 10, totalItems: 2, totalPages: 1 });
    expect(el.textContent).toContain('Rastreio: BR123SKY');

    const cancelButtons = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .filter((b) => b.textContent?.includes('Cancelar pedido'));
    expect(cancelButtons).toHaveLength(1);

    cancelButtons[0].click();
    fixture.detectChanges();

    expect(dialogMock.open).toHaveBeenCalled();
    expect(pedidoApi.cancelarPedido).toHaveBeenCalledWith(10);
    expect(snackBarMock.open).toHaveBeenCalled();
  });
});
