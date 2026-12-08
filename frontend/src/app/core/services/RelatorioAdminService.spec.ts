import { HttpResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { DashboardRelatorioResponse } from '../models/relatorios/DashboardRelatorio';
import { RelatorioAdminService } from './RelatorioAdminService';

describe('RelatorioAdminService', () => {
  let service: RelatorioAdminService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RelatorioAdminService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('consulta o dashboard com os query params de filtro', () => {
    const respostaMock = { filtro: { periodo: '30D' } } as DashboardRelatorioResponse;
    let recebido: DashboardRelatorioResponse | undefined;

    service
      .obterDashboard({ periodo: '30D', limiteEstoqueBaixo: 8, topLimit: 5 })
      .subscribe((res) => (recebido = res));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/relatorios/dashboard`
        && r.params.get('periodo') === '30D'
        && r.params.get('limiteEstoqueBaixo') === '8'
        && r.params.get('topLimit') === '5',
    );
    expect(req.request.method).toBe('GET');
    req.flush(respostaMock);

    expect(recebido).toEqual(respostaMock);
  });

  it('solicita exportação PDF com responseType blob e datas personalizadas', () => {
    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    let resposta: HttpResponse<Blob> | undefined;

    service
      .exportarPdf({ periodo: 'CUSTOM', dataInicio: '2026-01-01', dataFim: '2026-01-31' })
      .subscribe((res) => (resposta = res));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/relatorios/export/pdf`
        && r.params.get('periodo') === 'CUSTOM'
        && r.params.get('dataInicio') === '2026-01-01'
        && r.params.get('dataFim') === '2026-01-31',
    );
    expect(req.request.responseType).toBe('blob');
    req.flush(blob, {
      headers: { 'Content-Disposition': 'attachment; filename="relatorio-executivo.pdf"' },
    });

    expect(resposta?.body).toBeInstanceOf(Blob);
    expect(service.extrairNomeArquivo(resposta!, 'fallback.pdf')).toBe('relatorio-executivo.pdf');
  });

  it('solicita exportação CSV por tipo tabular', () => {
    const blob = new Blob(['\uFEFFUF;Pedidos\nSP;3'], { type: 'text/csv; charset=UTF-8' });
    let resposta: HttpResponse<Blob> | undefined;

    service.exportarCsv('vendas-estados', { periodo: '90D' }).subscribe((res) => (resposta = res));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/relatorios/export/csv/vendas-estados`
        && r.params.get('periodo') === '90D',
    );
    expect(req.request.responseType).toBe('blob');
    req.flush(blob);

    expect(service.extrairNomeArquivo(resposta!, 'vendas-estados.csv')).toBe('vendas-estados.csv');
  });
});
