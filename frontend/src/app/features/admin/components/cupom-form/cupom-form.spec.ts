import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CupomService } from '../../../../core/services/CupomService';
import { CupomForm } from './cupom-form';

describe('CupomForm', () => {
  const cupomService = {
    findById: vi.fn(),
    save: vi.fn(),
    update: vi.fn(),
  };

  beforeEach(async () => {
    cupomService.findById.mockReset();
    cupomService.save.mockReset();
    cupomService.update.mockReset();

    await TestBed.configureTestingModule({
      imports: [CupomForm],
      providers: [
        provideRouter([]),
        { provide: CupomService, useValue: cupomService },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({}) } },
        },
      ],
    }).compileComponents();
  });

  it('creates a PERCENTUAL coupon and maps server validation error', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(CupomForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.form.patchValue({
      codigo: 'novo10',
      descricao: 'Cupom de boas-vindas',
      tipoDesconto: 'PERCENTUAL',
      valorDesconto: 10,
      descontoMaximo: 200,
      valorMinimoPedido: 500,
      dataInicio: '2026-01-01T00:00',
      dataFim: '2027-01-01T00:00',
      limiteUsosTotal: 50,
      limiteUsosPorCliente: 1,
      ativo: true,
    });

    cupomService.save.mockReturnValueOnce(
      throwError(() => ({ error: { field: 'codigo', detail: 'Já existe um cupom cadastrado com este código' } })),
    );
    comp.salvar();
    expect(comp.form.get('codigo')?.hasError('serverError')).toBe(true);

    cupomService.save.mockReturnValueOnce(of({ id: 10, codigo: 'NOVO10' }));
    comp.form.get('codigo')?.setErrors(null);
    comp.salvar();

    expect(cupomService.save).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: 'NOVO10',
        tipoDesconto: 'PERCENTUAL',
        valorDesconto: 10,
      }),
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/cupons']);
  });

  it('allows saving FRETE_GRATIS without requiring valorDesconto', () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    cupomService.save.mockReturnValue(of({ id: 11, codigo: 'FRETEOK' }));

    const fixture = TestBed.createComponent(CupomForm);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    comp.form.patchValue({
      codigo: 'FRETEOK',
      tipoDesconto: 'FRETE_GRATIS',
      dataInicio: '2026-01-01T00:00',
      dataFim: '2027-01-01T00:00',
      ativo: true,
    });

    expect(comp.form.valid).toBe(true);
    comp.salvar();
    expect(cupomService.save).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: 'FRETEOK',
        tipoDesconto: 'FRETE_GRATIS',
        valorDesconto: 0,
      }),
    );
  });
});
