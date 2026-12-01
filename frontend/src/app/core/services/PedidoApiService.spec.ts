import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PedidoApiService } from './PedidoApiService';

describe('PedidoApiService', () => {
  let service: PedidoApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PedidoApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PedidoApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists customer orders and fetches order detail', () => {
    service.listarMeusPedidos(1, 5).subscribe();
    const listReq = http.expectOne('http://localhost:8080/pedidos?page=1&pageSize=5');
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ items: [], page: 1, pageSize: 5, totalItems: 0, totalPages: 0 });

    service.obterMeuPedido(12).subscribe();
    const detailReq = http.expectOne('http://localhost:8080/pedidos/12');
    expect(detailReq.request.method).toBe('GET');
    detailReq.flush({ id: 12 });
  });

  it('fetches current payment, retries, synchronizes, and cancels an order', () => {
    service.obterPagamentoAtual(12).subscribe();
    const atualReq = http.expectOne('http://localhost:8080/pedidos/12/pagamento-atual');
    expect(atualReq.request.method).toBe('GET');
    atualReq.flush({ id: 44, statusPagamento: 'PENDENTE' });

    service.retentarPagamento(12, 'PIX').subscribe();
    const retryReq = http.expectOne('http://localhost:8080/pedidos/12/pagamentos/retentar');
    expect(retryReq.request.method).toBe('POST');
    expect(retryReq.request.body).toEqual({ metodoPagamento: 'PIX' });
    retryReq.flush({ id: 45, statusPagamento: 'PROCESSANDO' });

    service.sincronizarPagamento(12).subscribe();
    const syncReq = http.expectOne('http://localhost:8080/pedidos/12/pagamentos/sincronizar');
    expect(syncReq.request.method).toBe('POST');
    expect(syncReq.request.body).toEqual({});
    syncReq.flush({ id: 12, statusPedido: 'PAGO' });

    service.cancelarPedido(12).subscribe();
    const cancelReq = http.expectOne('http://localhost:8080/pedidos/12/cancelar');
    expect(cancelReq.request.method).toBe('PATCH');
    expect(cancelReq.request.body).toEqual({});
    cancelReq.flush({ id: 12, statusPedido: 'CANCELADO' });
  });

  it('lists all admin orders and updates logistic status with optional tracking code', () => {
    service.listarTodosAdmin(0, 10).subscribe();
    const adminListReq = http.expectOne('http://localhost:8080/pedidos/admin?page=0&pageSize=10');
    expect(adminListReq.request.method).toBe('GET');
    adminListReq.flush({ items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 });

    service.atualizarStatusAdmin(12, 'ENVIADO', ' SKY999BR ').subscribe();
    const statusReq = http.expectOne('http://localhost:8080/pedidos/admin/12/status');
    expect(statusReq.request.method).toBe('PATCH');
    expect(statusReq.request.body).toEqual({
      statusPedido: 'ENVIADO',
      codigoRastreio: 'SKY999BR',
    });
    statusReq.flush({ id: 12, statusPedido: 'ENVIADO', codigoRastreio: 'SKY999BR' });
  });

  it('envia status opcional na listagem administrativa de pedidos', () => {
    service.listarTodosAdmin(0, 10, 'PAGO').subscribe();

    const req = http.expectOne('http://localhost:8080/pedidos/admin?page=0&pageSize=10&status=PAGO');
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 });
  });
});
