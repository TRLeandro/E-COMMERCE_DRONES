import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drone, DroneImagem } from '../../../../core/models/drone/Drone';
import { DroneService } from '../../../../core/services/DroneService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DroneImagemCropDialogComponent } from '../drone-imagem-crop-dialog/drone-imagem-crop-dialog';
import { DroneImagemDialog } from './drone-imagem-dialog';

describe('DroneImagemDialog', () => {
  let fixture: ComponentFixture<DroneImagemDialog>;
  let component: DroneImagemDialog;
  let droneServiceSpy: {
    findById: ReturnType<typeof vi.fn>;
    uploadImagem: ReturnType<typeof vi.fn>;
    excluirImagem: ReturnType<typeof vi.fn>;
    obterUrlImagem: ReturnType<typeof vi.fn>;
  };
  let dialogMock: { open: ReturnType<typeof vi.fn> };
  let dialogRefMock: { close: ReturnType<typeof vi.fn> };
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.fn>;

  const imagemPrincipalSalva: DroneImagem = {
    id: 101,
    caminho: '/drones/imagens/101/arquivo',
    principal: true,
    ordem: 0,
  };

  const imagemSecundariaSalva: DroneImagem = {
    id: 102,
    caminho: '/drones/imagens/102/arquivo',
    principal: false,
    ordem: 1,
  };

  const criarDrone = (imagens: DroneImagem[] = [imagemPrincipalSalva]): Drone => ({
    id: 10,
    nome: 'Skyline Falcon Pro',
    marca: { id: 1, nome: 'DJI' },
    modelo: { id: 2, nome: 'Air 3S', marcaId: 1 },
    preco: 7500,
    precoPromocional: 6750,
    percentualDesconto: 10,
    nomePromocao: 'Semana do Voo',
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
    imagens,
  });

  const criarArquivoImagem = (nome = 'falcon-frente.webp', tipo = 'image/webp', tamanhoBytes = 2048): File => {
    const conteudo = new Uint8Array(tamanhoBytes);
    return new File([conteudo], nome, { type: tipo });
  };

  const simularSelecaoArquivo = (arquivo: File): void => {
    const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [arquivo],
    });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  const montarComponente = async (droneInicial: Drone = criarDrone()): Promise<void> => {
    droneServiceSpy = {
      findById: vi.fn().mockReturnValue(of(droneInicial)),
      uploadImagem: vi.fn().mockReturnValue(of(droneInicial)),
      excluirImagem: vi.fn().mockReturnValue(of(undefined)),
      obterUrlImagem: vi.fn((img: DroneImagem) => `http://localhost:8080${img.caminho}`),
    };
    dialogMock = {
      open: vi.fn((_component: unknown, config?: { data?: { arquivo?: File } }) => ({
        afterClosed: () =>
          of(
            config?.data?.arquivo
              ? { arquivo: config.data.arquivo, largura: 800, altura: 800 }
              : undefined,
          ),
      })),
    };
    dialogRefMock = {
      close: vi.fn(),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [DroneImagemDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: droneInicial },
        { provide: DroneService, useValue: droneServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefMock },
      ],
    }).overrideProvider(MatDialog, { useValue: dialogMock });

    await TestBed.compileComponents();
    fixture = TestBed.createComponent(DroneImagemDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(() => {
    let seq = 0;
    createObjectUrlSpy = vi.fn(() => `blob:http://localhost/previa-${++seq}`);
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

  it('carrega imagens cadastradas e marca principal automaticamente quando o drone ainda não possui fotos', async () => {
    await montarComponente(criarDrone([]));

    expect(droneServiceSpy.findById).toHaveBeenCalledWith(10);
    expect(component.imagens).toEqual([]);
    expect(component.principal).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('0/5 imagens');
    expect(fixture.nativeElement.textContent).toContain('Este drone ainda não possui imagens.');
  });

  it('exibe prévia do card do catálogo com dados reais do drone antes de salvar definitivamente', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    const arquivo = criarArquivoImagem('falcon-capa.png', 'image/png', 150 * 1024);

    simularSelecaoArquivo(arquivo);

    expect(droneServiceSpy.uploadImagem).not.toHaveBeenCalled();
    expect(createObjectUrlSpy).toHaveBeenCalledWith(arquivo);
    expect(component.previewUrl).toBe('blob:http://localhost/previa-1');

    const previaSecao = fixture.nativeElement.querySelector('.store-preview') as HTMLElement;
    expect(previaSecao).not.toBeNull();
    expect(previaSecao.textContent).toContain('Prévia antes de salvar');
    expect(previaSecao.textContent).toContain('Skyline Falcon Pro');
    expect(previaSecao.textContent).toContain('DJI');
    expect(previaSecao.textContent).toContain('Air 3S');
    expect(previaSecao.textContent).toContain('45 min');
    expect(previaSecao.textContent).toContain('20 km');
    expect(previaSecao.textContent).toContain('-10%');
    expect(previaSecao.textContent).toContain('150 KB');
    expect(previaSecao.textContent).toContain('entrará apenas na galeria do produto');

    const previewImg = previaSecao.querySelector('.preview-card-img') as HTMLImageElement;
    expect(previewImg).not.toBeNull();
    expect(previewImg.src).toContain('blob:http://localhost/previa-1');
  });

  it('só cria a prévia após confirmar o recorte inicial 1:1', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));

    const arquivoOriginal = criarArquivoImagem('falcon-original.png', 'image/png');
    const arquivoRecortado = criarArquivoImagem('falcon-original.png', 'image/png', 1024);
    const recorteEmEspera = new Subject<
      { arquivo: File; largura: number; altura: number } | undefined
    >();
    dialogMock.open.mockReturnValueOnce({ afterClosed: () => recorteEmEspera });

    simularSelecaoArquivo(arquivoOriginal);

    expect(dialogMock.open).toHaveBeenCalledWith(
      DroneImagemCropDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          arquivo: arquivoOriginal,
          nomeDrone: 'Skyline Falcon Pro',
          proporcaoInicial: '1:1',
        }),
      }),
    );
    expect(component.arquivoSelecionado).toBeNull();
    expect(component.previewUrl).toBeNull();
    expect(createObjectUrlSpy).not.toHaveBeenCalled();

    recorteEmEspera.next({ arquivo: arquivoRecortado, largura: 480, altura: 480 });
    recorteEmEspera.complete();
    fixture.detectChanges();

    expect(component.arquivoSelecionado).toBe(arquivoRecortado);
    expect(component.previewUrl).toBe('blob:http://localhost/previa-1');
    expect(createObjectUrlSpy).toHaveBeenCalledWith(arquivoRecortado);
  });

  it('descartar o editor de recorte mantém a imagem fora da prévia e da fila de envio', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    dialogMock.open.mockReturnValueOnce({ afterClosed: () => of(undefined) });

    simularSelecaoArquivo(criarArquivoImagem());

    expect(component.arquivoSelecionado).toBeNull();
    expect(component.previewUrl).toBeNull();
    expect(droneServiceSpy.uploadImagem).not.toHaveBeenCalled();
    expect(createObjectUrlSpy).not.toHaveBeenCalled();
  });

  it('alterna para prévia da página do produto e permite comparar com imagens já salvas', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva, imagemSecundariaSalva]));
    simularSelecaoArquivo(criarArquivoImagem('falcon-lateral.webp', 'image/webp', 80 * 1024));

    const abaDetalhes = fixture.nativeElement.querySelector('#tab-previa-detalhes') as HTMLButtonElement;
    abaDetalhes.click();
    fixture.detectChanges();

    expect(component.modoPrevia).toBe('detalhes');
    const miniaturas = fixture.nativeElement.querySelectorAll('.preview-thumb-btn') as NodeListOf<HTMLButtonElement>;
    expect(miniaturas.length).toBe(3);

    const imagemPrincipalPrevia = fixture.nativeElement.querySelector('.preview-detail-main img') as HTMLImageElement;
    expect(imagemPrincipalPrevia.src).toContain('blob:http://localhost/previa-1');
    expect(fixture.nativeElement.querySelector('.preview-detail-badge')?.textContent).toContain(
      'Nova imagem (não salva)',
    );

    // Seleciona a primeira miniatura (imagem já salva)
    miniaturas[0].click();
    fixture.detectChanges();

    const imagemAtualizada = fixture.nativeElement.querySelector('.preview-detail-main img') as HTMLImageElement;
    expect(imagemAtualizada.src).toContain('/drones/imagens/101/arquivo');
    expect(fixture.nativeElement.querySelector('.preview-detail-badge')?.textContent).toContain('Imagem já salva');
  });

  it('posiciona a nova foto como primeira miniatura e exibe selo de capa quando marcada como principal', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    simularSelecaoArquivo(criarArquivoImagem());

    const checkboxInput = fixture.nativeElement.querySelector('mat-checkbox input[type="checkbox"]') as HTMLInputElement;
    checkboxInput.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.principal).toBe(true);
    expect(fixture.nativeElement.querySelector('.preview-cover-badge')?.textContent).toContain('Capa do catálogo');
    expect(component.miniaturasPrevia[0].nova).toBe(true);
    expect(component.miniaturasPrevia[0].principal).toBe(true);
    expect(component.miniaturasPrevia[1].principal).toBe(false);
  });

  it('descarta a prévia sem enviar para a API e revoga a Object URL', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    simularSelecaoArquivo(criarArquivoImagem());

    const botaoDescartar = fixture.nativeElement.querySelector('.store-preview-actions .btn-secondary') as HTMLButtonElement;
    botaoDescartar.click();
    fixture.detectChanges();

    expect(droneServiceSpy.uploadImagem).not.toHaveBeenCalled();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/previa-1');
    expect(component.arquivoSelecionado).toBeNull();
    expect(component.previewUrl).toBeNull();
    expect(fixture.nativeElement.querySelector('.store-preview')).toBeNull();
  });

  it('valida formato, tamanho máximo de 8 MB e limite de 5 imagens sem gerar prévia', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));

    simularSelecaoArquivo(criarArquivoImagem('manual.pdf', 'application/pdf', 1024));
    expect(component.previewUrl).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Formato inválido');

    const arquivoGrande = new File([new Uint8Array(10)], 'gigante.png', { type: 'image/png' });
    Object.defineProperty(arquivoGrande, 'size', { value: 9 * 1024 * 1024 });
    simularSelecaoArquivo(arquivoGrande);
    expect(component.previewUrl).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('no máximo 8 MB');

    const cincoImagens: DroneImagem[] = [0, 1, 2, 3, 4].map((ordem) => ({
      id: 200 + ordem,
      caminho: `/drones/imagens/${200 + ordem}/arquivo`,
      principal: ordem === 0,
      ordem,
    }));
    await montarComponente(criarDrone(cincoImagens));
    simularSelecaoArquivo(criarArquivoImagem());
    expect(component.previewUrl).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('limite de 5 imagens');
  });

  it('salva a imagem definitivamente somente ao confirmar, bloqueia envio duplicado e recarrega galeria', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    const uploadSubject = new Subject<Drone>();
    droneServiceSpy.uploadImagem.mockReturnValue(uploadSubject.asObservable());

    const arquivo = criarArquivoImagem('aprovada.webp', 'image/webp', 4096);
    simularSelecaoArquivo(arquivo);

    const botaoSalvar = fixture.nativeElement.querySelector('.store-preview-actions .btn-primary') as HTMLButtonElement;
    botaoSalvar.click();
    botaoSalvar.click();
    fixture.detectChanges();

    expect(droneServiceSpy.uploadImagem).toHaveBeenCalledTimes(1);
    expect(droneServiceSpy.uploadImagem).toHaveBeenCalledWith(10, arquivo, false, 1);
    expect(component.enviando).toBe(true);
    expect(botaoSalvar.disabled).toBe(true);

    const droneAtualizado = criarDrone([imagemPrincipalSalva, imagemSecundariaSalva]);
    droneServiceSpy.findById.mockReturnValue(of(droneAtualizado));
    uploadSubject.next(droneAtualizado);
    uploadSubject.complete();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.enviando).toBe(false);
    expect(component.previewUrl).toBeNull();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/previa-1');
    expect(component.imagens.length).toBe(2);
    expect(fixture.nativeElement.querySelector('.dialog-success')?.textContent).toContain(
      'Imagem salva na loja com sucesso.',
    );
  });

  it('mantém a prévia visível e exibe erro quando o upload falha no backend', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    droneServiceSpy.uploadImagem.mockReturnValue(
      throwError(() => ({ status: 422, error: { detail: 'Imagem corrompida.' } })),
    );

    simularSelecaoArquivo(criarArquivoImagem());

    const botaoSalvar = fixture.nativeElement.querySelector('.store-preview-actions .btn-primary') as HTMLButtonElement;
    botaoSalvar.click();
    fixture.detectChanges();

    expect(component.enviando).toBe(false);
    expect(component.previewUrl).toBe('blob:http://localhost/previa-1');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Imagem corrompida.');
    expect(fixture.nativeElement.querySelector('.store-preview')).not.toBeNull();
  });

  it('confirma antes de excluir imagem cadastrada e revoga Object URL ao destruir o diálogo', async () => {
    await montarComponente(criarDrone([imagemPrincipalSalva]));
    simularSelecaoArquivo(criarArquivoImagem());

    dialogMock.open.mockReturnValue({
      afterClosed: () => of(true),
    });

    const botaoExcluir = fixture.nativeElement.querySelector('.image-info button') as HTMLButtonElement;
    botaoExcluir.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(dialogMock.open).toHaveBeenCalledWith(ConfirmDialogComponent, {
      data: {
        titulo: 'Remover imagem',
        mensagem: 'Deseja realmente remover esta imagem do drone?',
      },
    });
    expect(droneServiceSpy.excluirImagem).toHaveBeenCalledWith(10, 101);
    expect(component.imagens).toEqual([]);

    fixture.destroy();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/previa-1');
  });
});
