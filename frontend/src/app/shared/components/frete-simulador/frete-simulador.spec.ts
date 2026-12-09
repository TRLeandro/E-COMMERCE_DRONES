import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FreteService } from '../../../core/services/FreteService';
import { FreteSimuladorComponent } from './frete-simulador';

describe('FreteSimuladorComponent', () => {
  let fixture: ComponentFixture<FreteSimuladorComponent>;
  const freteService = {
    disponivel: true,
    calcular: vi.fn(),
  };

  beforeEach(async () => {
    freteService.calcular.mockReset();
    await TestBed.configureTestingModule({
      imports: [FreteSimuladorComponent],
      providers: [{ provide: FreteService, useValue: freteService }],
    }).compileComponents();

    fixture = TestBed.createComponent(FreteSimuladorComponent);
    fixture.componentRef.setInput('itens', [{ droneId: 9, quantidade: 1 }]);
    fixture.detectChanges();
  });

  it('validates incomplete CEP before calling backend', () => {
    const input = fixture.nativeElement.querySelector('#frete-cep-input') as HTMLInputElement;
    input.value = '7700';
    input.dispatchEvent(new Event('input'));
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(freteService.calcular).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Informe um CEP válido com 8 dígitos.');
  });

  it('renders shipping options including free shipping badge when returned', () => {
    freteService.calcular.mockReturnValue(
      of({
        cepDestino: '01310-100',
        ufDestino: 'SP',
        regiaoDestino: 'Sudeste',
        pesoTotalGramas: 900,
        subtotalItens: 6500,
        valorMinimoFreteGratis: 5000,
        opcoes: [
          {
            modalidade: 'ECONOMICO',
            nome: 'Frete Econômico (PAC)',
            valor: 0,
            valorOriginal: 49.9,
            gratis: true,
            prazoDiasUteis: 7,
            descricao: 'Frete grátis automático',
          },
          {
            modalidade: 'EXPRESSO',
            nome: 'Frete Expresso (SEDEX)',
            valor: 89.9,
            valorOriginal: 89.9,
            gratis: false,
            prazoDiasUteis: 3,
            descricao: 'Entrega prioritária',
          },
        ],
      }),
    );

    const input = fixture.nativeElement.querySelector('#frete-cep-input') as HTMLInputElement;
    input.value = '01310100';
    input.dispatchEvent(new Event('input'));
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent.replace(/\u00a0/g, ' ');
    expect(freteService.calcular).toHaveBeenCalledWith({
      cepDestino: '01310100',
      itens: [{ droneId: 9, quantidade: 1 }],
    });
    expect(text).toContain('Frete Econômico (PAC)');
    expect(text).toContain('Grátis');
    expect(text).toContain('R$ 89,90');
  });

  it('shows inline error alert when API calculation fails', () => {
    freteService.calcular.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { detail: 'CEP fora da área de cobertura nacional' },
          }),
      ),
    );

    const input = fixture.nativeElement.querySelector('#frete-cep-input') as HTMLInputElement;
    input.value = '99999999';
    input.dispatchEvent(new Event('input'));
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('CEP fora da área de cobertura nacional');
  });
});
