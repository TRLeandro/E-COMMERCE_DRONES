import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drone, DroneImagem } from '../../../../core/models/drone/Drone';
import { DroneService } from '../../../../core/services/DroneService';
import { DroneImagemCropDialogComponent } from '../drone-imagem-crop-dialog/drone-imagem-crop-dialog';
import { DroneImagemDialog } from './drone-imagem-dialog';

describe('DroneImagemDialog - Integração com Recorte', () => {
  let fixture: ComponentFixture<DroneImagemDialog>;
  let component: DroneImagemDialog;
  let droneServiceSpy: {
    findById: ReturnType<typeof vi.fn>;
    uploadImagem: ReturnType<typeof vi.fn>;
    excluirImagem: ReturnType<typeof vi.fn>;
    obterUrlImagem: ReturnType<typeof vi.fn>;
  };
  let dialogMock: { open: ReturnType<typeof vi.fn> };
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.fn>;

  const droneBase: Drone = {
    id: 10,
    nome: 'Skyline Falcon Pro',
    marca: { id: 1, nome: 'DJI' },
    modelo: { id: 2, nome: 'Air 3S', marcaId: 1 },
    preco: 7500,
    quantidadeDisponivel: 4,
    ativa: true,
    tempoVooPratico: 45,
    pesoDecolagem: 724,
    altitudeMaxima: 6000,
    velocidadeMaxima: 75,
    alcanceTransmissao: 20000,
    possuiCamera: true,
    quantidadeMotores: 4,
    comControleRemoto: true,
    controladoPorAplicativo: true,
    quantidadeBaterias: 2,
    duracaoBateria: '45 min',
    frequenciaWifi: '5.8 GHz',
    possuiGPS: true,
    cameraId: 1,
    fornecedorId: 1,
    imagens: [],
  };

  beforeEach(async () => {
    let seq = 0;
    createObjectUrlSpy = vi.fn(() => `blob:http://localhost/dlg-crop-${++seq}`);
    revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });

    droneServiceSpy = {
      findById: vi.fn().mockReturnValue(of(droneBase)),
      uploadImagem: vi.fn().mockReturnValue(
        of({
          ...droneBase,
          imagens: [{ id: 1, caminho: '/drones/imagens/1/arquivo', principal: true, ordem: 0 }] satisfies DroneImagem[],
        }),
      ),
      excluirImagem: vi.fn().mockReturnValue(of(undefined)),
      obterUrlImagem: vi.fn((img: DroneImagem) => `http://localhost:8080${img.caminho}`),
    };
    dialogMock = {
      open: vi.fn().mockReturnValue({ afterClosed: () => of(undefined) }),
    };

    await TestBed.configureTestingModule({
      imports: [DroneImagemDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: droneBase },
        { provide: DroneService, useValue: droneServiceSpy },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .compileComponents();

    fixture = TestBed.createComponent(DroneImagemDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture?.destroy();
    vi.restoreAllMocks();
  });

  it('abre DroneImagemCropDialogComponent pelo botão Cortar imagem e envia o arquivo recortado', () => {
    const arquivoOriginal = new File([new Uint8Array(2048)], 'original.jpg', { type: 'image/jpeg' });
    const arquivoRecortado = new File([new Uint8Array(1024)], 'original.jpg', { type: 'image/jpeg' });

    const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [arquivoOriginal] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    dialogMock.open.mockReturnValueOnce({
      afterClosed: () => of({ arquivo: arquivoRecortado, largura: 800, altura: 600 }),
    });

    const botaoCortar = Array.from(
      fixture.nativeElement.querySelectorAll('.store-preview-actions button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.includes('Cortar imagem'))!;
    expect(botaoCortar).toBeDefined();

    botaoCortar.click();
    fixture.detectChanges();

    expect(dialogMock.open).toHaveBeenCalledWith(
      DroneImagemCropDialogComponent,
      expect.objectContaining({
        data: { arquivo: arquivoOriginal, nomeDrone: 'Skyline Falcon Pro' },
      }),
    );
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/dlg-crop-1');
    expect(component.arquivoSelecionado).toBe(arquivoRecortado);
    expect(component.previewUrl).toBe('blob:http://localhost/dlg-crop-2');
    expect(component.previewDimensoes).toEqual({ largura: 800, altura: 600 });

    const botaoSalvar = fixture.nativeElement.querySelector('.store-preview-actions .btn-primary') as HTMLButtonElement;
    botaoSalvar.click();
    fixture.detectChanges();

    expect(droneServiceSpy.uploadImagem).toHaveBeenCalledWith(10, arquivoRecortado, true, 0);
  });
});
