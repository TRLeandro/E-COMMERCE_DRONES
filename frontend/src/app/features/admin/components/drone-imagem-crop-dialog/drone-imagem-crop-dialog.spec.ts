import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DroneImagemCropDialogComponent,
  DroneImagemCropDialogData,
} from './drone-imagem-crop-dialog';

describe('DroneImagemCropDialogComponent', () => {
  let fixture: ComponentFixture<DroneImagemCropDialogComponent>;
  let component: DroneImagemCropDialogComponent;
  let dialogRefMock: { close: ReturnType<typeof vi.fn> };
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.fn>;

  const criarArquivo = (nome = 'drone-original.png', tipo = 'image/png'): File =>
    new File([new Uint8Array(1024)], nome, { type: tipo });

  const montarDialogo = async (dados: Partial<DroneImagemCropDialogData> = {}): Promise<void> => {
    dialogRefMock = { close: vi.fn() };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [DroneImagemCropDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            arquivo: dados.arquivo ?? criarArquivo(),
            nomeDrone: dados.nomeDrone ?? 'DJI Air 3S',
          },
        },
        { provide: MatDialogRef, useValue: dialogRefMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DroneImagemCropDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const simularCargaImagem = (naturalWidth = 1600, naturalHeight = 900): HTMLImageElement => {
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: naturalWidth });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: naturalHeight });
    img.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    return img;
  };

  beforeEach(() => {
    let seq = 0;
    createObjectUrlSpy = vi.fn(() => `blob:http://localhost/crop-${++seq}`);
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
  });

  afterEach(() => {
    fixture?.destroy();
    vi.restoreAllMocks();
  });

  it('inicializa com recorte 1:1 móvel e calcula o quadrado para uma imagem panorâmica', async () => {
    await montarDialogo();

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(component.proporcao()).toBe('1:1');

    simularCargaImagem(1200, 480);

    expect(component.carregando()).toBe(false);
    expect(component.dimensoesImagem()).toEqual({ largura: 1200, altura: 480 });
    expect(component.recorte()).toEqual({ x: 0.3, y: 0, largura: 0.4, altura: 1 });
    expect(component.dimensoesSaida()).toEqual({ largura: 480, altura: 480 });
    expect(fixture.nativeElement.textContent).toContain('Saída: 480 × 480 px');
  });

  it('permite arrastar o quadrado pela imagem sem alterar a proporção', async () => {
    await montarDialogo();
    const img = simularCargaImagem(1200, 480);
    vi.spyOn(img, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 480));

    component.iniciarArraste(
      new MouseEvent('pointerdown', { clientX: 600, clientY: 240 }) as PointerEvent,
    );
    component.aoMoverPonteiro(
      new MouseEvent('pointermove', { clientX: 900, clientY: 240 }) as PointerEvent,
    );
    fixture.detectChanges();

    expect(component.recorte()).toEqual({ x: 0.55, y: 0, largura: 0.4, altura: 1 });
    expect(component.dimensoesSaida()).toEqual({ largura: 480, altura: 480 });
  });

  it('alterna presets de proporção e redefine o recorte corretamente', async () => {
    await montarDialogo();
    simularCargaImagem(1600, 900);

    const botoes = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const botaoQuadrado = botoes.find((b) => b.textContent?.includes('1:1 (Quadrado)'))!;
    botaoQuadrado.click();
    fixture.detectChanges();

    expect(component.proporcao()).toBe('1:1');
    expect(component.dimensoesSaida()).toEqual({ largura: 900, altura: 900 });

    component.recorte.set({ x: 0.25, y: 0.1, largura: 0.25, altura: 0.44 });
    fixture.detectChanges();

    const botaoRedefinir = botoes.find((b) => b.textContent?.includes('Redefinir'))!;
    botaoRedefinir.click();
    fixture.detectChanges();

    expect(component.dimensoesSaida()).toEqual({ largura: 900, altura: 900 });
  });

  it('exporta a área recortada via Canvas e retorna o novo File ao fechar o diálogo', async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
      cb(new Blob([new Uint8Array(512)], { type: type ?? 'image/png' }));
    });

    await montarDialogo({ arquivo: criarArquivo('meu-drone.png', 'image/png') });
    simularCargaImagem(1600, 900);

    const botaoAplicar = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.includes('Aplicar recorte'))!;
    botaoAplicar.click();
    fixture.detectChanges();

    expect(drawImage).toHaveBeenCalledWith(
      expect.any(HTMLImageElement),
      350,
      0,
      900,
      900,
      0,
      0,
      900,
      900,
    );
    expect(dialogRefMock.close).toHaveBeenCalledWith({
      arquivo: expect.objectContaining({ name: 'meu-drone.png', type: 'image/png' }),
      largura: 900,
      altura: 900,
    });
  });

  it('cancela sem retornar payload e revoga URLs temporárias ao destruir', async () => {
    await montarDialogo();

    const botaoCancelar = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.trim() === 'Cancelar')!;
    botaoCancelar.click();

    expect(dialogRefMock.close).toHaveBeenCalledWith();

    fixture.destroy();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/crop-1');
  });
});
