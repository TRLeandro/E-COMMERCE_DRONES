import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { EnderecoApiService } from '../../../../core/services/EnderecoApiService';
import { EnderecoService } from '../../../../core/services/EnderecoService';
import { EnderecosPage } from './enderecos-page';

describe('EnderecosPage', () => {
  const enderecoApi = {
    listar: vi.fn(() => of({
      items: [],
      page: 0,
      pageSize: 100,
      totalItems: 0,
      totalPages: 0,
    })),
    adicionar: vi.fn(),
    editar: vi.fn(),
    remover: vi.fn(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnderecosPage],
      providers: [
        { provide: EnderecoApiService, useValue: enderecoApi },
        { provide: EnderecoService, useValue: { buscarCep: vi.fn() } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('valida rua, bairro, cidade, estado e CEP com os padrões do backend', () => {
    const fixture = TestBed.createComponent(EnderecosPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.enderecoForm.setValue({
      rua: 'Rua (A)',
      bairro: 'A',
      cidade: 'A',
      estado: 'São',
      cep: '123',
      principal: false,
    });

    expect(component.enderecoForm.controls.rua.hasError('pattern')).toBe(true);
    expect(component.enderecoForm.controls.bairro.hasError('pattern')).toBe(true);
    expect(component.enderecoForm.controls.cidade.hasError('pattern')).toBe(true);
    expect(component.enderecoForm.controls.estado.hasError('pattern')).toBe(true);
    expect(component.enderecoForm.controls.cep.hasError('pattern')).toBe(true);

    component.enderecoForm.setValue({
      rua: 'Rua A, 10',
      bairro: 'Centro',
      cidade: 'São Paulo',
      estado: 'SP',
      cep: '01000-000',
      principal: false,
    });

    expect(component.enderecoForm.valid).toBe(true);
  });
});
