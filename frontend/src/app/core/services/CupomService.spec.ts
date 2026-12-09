import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CupomService } from './CupomService';

describe('CupomService', () => {
  let service: CupomService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CupomService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists paginated coupons with optional search term', () => {
    service.findAll(0, 10, 'BEMVINDO').subscribe();

    const req = httpMock.expectOne(
      `${environment.apiUrl}/cupons/admin?page=0&pageSize=10&termo=BEMVINDO`,
    );
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 });
  });

  it('validates coupon preview at POST /cupons/validar', () => {
    const payload = {
      codigo: 'BEMVINDO10',
      itens: [{ droneId: 9, quantidade: 1 }],
      enderecoId: 3,
      modalidadeFrete: 'ECONOMICO' as const,
    };

    service.validar(payload).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/cupons/validar`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ valido: true, codigo: 'BEMVINDO10' });
  });

  it('toggles coupon active state with PATCH /cupons/admin/{id}/ativo', () => {
    service.alternarAtivo(5, false).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/cupons/admin/5/ativo`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ ativo: false });
    req.flush({ id: 5, ativo: false });
  });
});
