import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PedidoDetalhe } from '../../../../core/models/checkout/Checkout';
import { PagedResponse } from '../../../../core/models/PagedResponse';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { PedidoList } from './pedido-list';

describe('PedidoList', () => {
  let fixture: ComponentFixture<PedidoList>;
  let pedidoApi: {
    listarTodosAdmin: ReturnType<typeof vi.fn>;
    atualizarStatusAdmin: ReturnType<typeof vi.fn>;
    sincronizarPagamento: ReturnType<typeof vi.fn>;
    cancelarPedido: ReturnType<typeof vi.fn>;
  };
  let dialogMock: { open: ReturnType<typeof vi.fn> };
  let snackBarMock: { open: ReturnType<typeof vi.fn> };

  const criarPedido = (overrides: Partial<PedidoDetalhe> = {}): PedidoDetalhe => ({
    id: 30,
    dataPedido: '2026-11-30T14:00:00',
    valorTotal: 8990,
    statusPedido: 'PAGO',
    usuarioId: 5,
    itens: [{ id: 1, droneId: 2, quantidade: 1, precoUnitario: 8990, subtotal: 8990 }],
    rua: 'Av. Principal',
    bairro: 'Centro',
    cidade: 'Palmas',
    estado: 'TO',
    cep: '77000-000',
    expiraEm: '2026-12-01T14:00:00',
    codigoRastreio: null,
    enviadoEm: null,
    entregueEm: null,
    ultimoPagamento: {
      id: 40,
      metodo: 'PIX',
      valor: 8990,
      statusPagamento: 'APROVADO',
      invoiceUrl: null,
      pixQrCodeBase64: null,
      pixCopiaECola: null,
      pixExpiracao: null,
      motivoRecusa: null,
      criadoEm: '2026-11-30T14:00:00',
      pagoEm: '2026-11-30T14:05:00',
    },
    pagamentos: [],
    ...overrides,
  });

  async function montar(resposta: PagedResponse<PedidoDetalhe>): Promise<HTMLElement> {
    pedidoApi.listarTodosAdmin.mockReturnValue(of(resposta));

    await TestBed.configureTestingModule({
      imports: [PedidoList],
      providers: [{ provide: PedidoApiService, useValue: pedidoApi }],
    })
      .overrideComponent(PedidoList, {
        set: {
          providers: [
            { provide: MatDialog, useValue: dialogMock },
            { provide: MatSnackBar, useValue: snackBarMock },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PedidoList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    pedidoApi = {
      listarTodosAdmin: vi.fn(),
      atualizarStatusAdmin: vi.fn(),
      sincronizarPagamento: vi.fn(),
      cancelarPedido: vi.fn(),
    };
    dialogMock = {
      open: vi.fn(() => ({ afterClosed: () => of(true) })),
    };
    snackBarMock = { open: vi.fn() };
  });

  it('shows empty state when no orders exist', async () => {
    const el = await montar({ items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 });
    expect(el.textContent).toContain('Nenhum pedido encontrado');
  });

  it('displays error message when loading orders fails', async () => {
    await TestBed.configureTestingModule({
      imports: [PedidoList],
      providers: [{ provide: PedidoApiService, useValue: pedidoApi }],
    }).compileComponents();
    pedidoApi.listarTodosAdmin.mockReturnValue(throwError(() => new Error('Fail')));

    fixture = TestBed.createComponent(PedidoList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Não foi possível carregar os pedidos.');
  });

  it('advances paid order through EM_SEPARACAO -> ENVIADO with tracking code -> ENTREGUE', async () => {
    const pago = criarPedido({ id: 30, statusPedido: 'PAGO' });
    const emSeparacao = criarPedido({ id: 30, statusPedido: 'EM_SEPARACAO' });
    const enviado = criarPedido({ id: 30, statusPedido: 'ENVIADO', codigoRastreio: 'SKY777BR' });
    const entregue = criarPedido({ id: 30, statusPedido: 'ENTREGUE', codigoRastreio: 'SKY777BR' });

    pedidoApi.atualizarStatusAdmin
      .mockReturnValueOnce(of(emSeparacao))
      .mockReturnValueOnce(of(enviado))
      .mockReturnValueOnce(of(entregue));

    const el = await montar({ items: [pago], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });

    const sepBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.includes('Iniciar separação')) as HTMLButtonElement;
    sepBtn.click();
    fixture.detectChanges();
    expect(pedidoApi.atualizarStatusAdmin).toHaveBeenCalledWith(30, 'EM_SEPARACAO', null);

    const inputRastreio = el.querySelector('input[aria-label="Código de rastreio do pedido 30"]') as HTMLInputElement;
    inputRastreio.value = 'SKY777BR';
    inputRastreio.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const enviarBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.includes('Marcar enviado')) as HTMLButtonElement;
    enviarBtn.click();
    fixture.detectChanges();
    expect(pedidoApi.atualizarStatusAdmin).toHaveBeenCalledWith(30, 'ENVIADO', 'SKY777BR');

    const entregueBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.includes('Confirmar entrega')) as HTMLButtonElement;
    entregueBtn.click();
    fixture.detectChanges();
    expect(pedidoApi.atualizarStatusAdmin).toHaveBeenCalledWith(30, 'ENTREGUE', null);
    expect(el.textContent).toContain('Entregue');
  });

  it('cancels an order after confirmation dialog', async () => {
    const pago = criarPedido({ id: 30, statusPedido: 'PAGO' });
    pedidoApi.cancelarPedido.mockReturnValue(of(criarPedido({ id: 30, statusPedido: 'CANCELADO' })));

    const el = await montar({ items: [pago], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 });
    const cancelBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.includes('Cancelar')) as HTMLButtonElement;
    cancelBtn.click();
    fixture.detectChanges();

    expect(dialogMock.open).toHaveBeenCalled();
    expect(pedidoApi.cancelarPedido).toHaveBeenCalledWith(30);
    expect(el.textContent).toContain('Cancelado');
  });

  it('consulta o servidor por status ao clicar nos chips de filtro e exibe o total real retornado', async () => {
    const pago = criarPedido({ id: 30, statusPedido: 'PAGO' });
    const pendente = criarPedido({ id: 31, statusPedido: 'PENDENTE' });
    pedidoApi.listarTodosAdmin
      .mockReturnValueOnce(of({ items: [pago, pendente], page: 0, pageSize: 10, totalItems: 12, totalPages: 2 }))
      .mockReturnValueOnce(of({ items: [pago], page: 0, pageSize: 10, totalItems: 5, totalPages: 1 }));

    await TestBed.configureTestingModule({
      imports: [PedidoList],
      providers: [{ provide: PedidoApiService, useValue: pedidoApi }],
    })
      .overrideComponent(PedidoList, {
        set: {
          providers: [
            { provide: MatDialog, useValue: dialogMock },
            { provide: MatSnackBar, useValue: snackBarMock },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PedidoList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const filtroPago = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.trim() === 'Pagos') as HTMLButtonElement;
    filtroPago.click();
    fixture.detectChanges();

    expect(pedidoApi.listarTodosAdmin).toHaveBeenNthCalledWith(1, 0, 10, null);
    expect(pedidoApi.listarTodosAdmin).toHaveBeenNthCalledWith(2, 0, 10, 'PAGO');
    expect(filtroPago.getAttribute('aria-pressed')).toBe('true');
    expect(el.textContent).toContain('5 pedidos');
    expect(el.textContent).toContain('(Pagos)');
  });

  it('aplica o filtro inicial quando recebe ?status=PAGO via query param da URL', async () => {
    const pago = criarPedido({ id: 30, statusPedido: 'PAGO' });
    pedidoApi.listarTodosAdmin.mockReturnValue(
      of({ items: [pago], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 }),
    );

    await TestBed.configureTestingModule({
      imports: [PedidoList],
      providers: [
        { provide: PedidoApiService, useValue: pedidoApi },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ status: 'PAGO' }) } },
        },
      ],
    })
      .overrideComponent(PedidoList, {
        set: {
          providers: [
            { provide: MatDialog, useValue: dialogMock },
            { provide: MatSnackBar, useValue: snackBarMock },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PedidoList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(pedidoApi.listarTodosAdmin).toHaveBeenCalledWith(0, 10, 'PAGO');
    expect(fixture.componentInstance.filtroStatus()).toBe('PAGO');
  });
});
