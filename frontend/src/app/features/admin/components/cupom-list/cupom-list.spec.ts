import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CupomResponse } from '../../../../core/models/cupom/Cupom';
import { CupomService } from '../../../../core/services/CupomService';
import { CupomList } from './cupom-list';

describe('CupomList', () => {
  const cupomExemplo: CupomResponse = {
    id: 1,
    codigo: 'BEMVINDO10',
    descricao: '10% na primeira compra',
    tipoDesconto: 'PERCENTUAL',
    valorDesconto: 10,
    valorMinimoPedido: 500,
    descontoMaximo: 500,
    dataInicio: '2026-01-01T00:00:00',
    dataFim: '2027-01-01T00:00:00',
    limiteUsosTotal: 100,
    usosAtuais: 2,
    limiteUsosPorCliente: 1,
    ativo: true,
    situacao: 'VIGENTE',
  };

  const cupomService = {
    findAll: vi.fn(),
    alternarAtivo: vi.fn(),
    delete: vi.fn(),
  };

  const dialogMock = {
    open: vi.fn(() => ({ afterClosed: () => of(true) })),
  };

  const snackMock = { open: vi.fn() };

  beforeEach(async () => {
    cupomService.findAll.mockReset();
    cupomService.alternarAtivo.mockReset();
    cupomService.delete.mockReset();
    dialogMock.open.mockClear();

    cupomService.findAll.mockReturnValue(
      of({ items: [cupomExemplo], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 }),
    );

    await TestBed.configureTestingModule({
      imports: [CupomList],
      providers: [
        provideRouter([]),
        { provide: CupomService, useValue: cupomService },
        { provide: MatDialog, useValue: dialogMock },
        { provide: MatSnackBar, useValue: snackMock },
      ],
    })
      .overrideComponent(CupomList, {
        set: { providers: [{ provide: MatDialog, useValue: dialogMock }, { provide: MatSnackBar, useValue: snackMock }] },
      })
      .compileComponents();
  });

  it('renders listed coupons and handles empty state', () => {
    const fixture: ComponentFixture<CupomList> = TestBed.createComponent(CupomList);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('BEMVINDO10');
    expect(fixture.nativeElement.textContent).toContain('Vigente');

    cupomService.findAll.mockReturnValue(
      of({ items: [], page: 0, pageSize: 10, totalItems: 0, totalPages: 0 }),
    );
    fixture.componentInstance.filtrar('INEXISTENTE');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nenhum cupom encontrado');
  });

  it('renders error state with retry and confirms before deleting', () => {
    cupomService.findAll.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { detail: 'Falha ao carregar cupons' },
          }),
      ),
    );
    const fixture = TestBed.createComponent(CupomList);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Falha ao carregar cupons');

    cupomService.findAll.mockReturnValue(
      of({ items: [cupomExemplo], page: 0, pageSize: 10, totalItems: 1, totalPages: 1 }),
    );
    fixture.componentInstance.carregarCupons();
    fixture.detectChanges();

    cupomService.delete.mockReturnValue(of(void 0));
    fixture.componentInstance.excluirCupom(cupomExemplo);

    expect(dialogMock.open).toHaveBeenCalled();
    expect(cupomService.delete).toHaveBeenCalledWith(1);
  });
});
