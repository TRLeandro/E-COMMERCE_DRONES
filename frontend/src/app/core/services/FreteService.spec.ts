import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { FreteService } from './FreteService';

describe('FreteService', () => {
  let service: FreteService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FreteService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('posts CEP and items to POST /frete/calcular', () => {
    const payload = { cepDestino: '77001-000', itens: [{ droneId: 9, quantidade: 1 }] };
    let respostaRecebida: unknown;

    service.calcular(payload).subscribe((res) => (respostaRecebida = res));

    const req = httpMock.expectOne(`${environment.apiUrl}/frete/calcular`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({
      cepDestino: '77001-000',
      ufDestino: 'TO',
      regiaoDestino: 'Norte',
      pesoTotalGramas: 350,
      subtotalItens: 899,
      valorMinimoFreteGratis: 5000,
      opcoes: [],
    });

    expect(respostaRecebida).toMatchObject({ ufDestino: 'TO' });
  });
});
