import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Camera } from '../../../../core/models/camera/Camera';
import { Drone, DroneImagem } from '../../../../core/models/drone/Drone';
import { Fornecedor } from '../../../../core/models/fornecedor/FornecedorRequest';
import { Marca } from '../../../../core/models/marca/Marca';
import { Modelo } from '../../../../core/models/modelo/Modelo';
import { PagedResponse } from '../../../../core/models/PagedResponse';
import { CameraService } from '../../../../core/services/CameraService';
import { DroneService } from '../../../../core/services/DroneService';
import { FornecedorService } from '../../../../core/services/FornecedorService';
import { MarcaService } from '../../../../core/services/MarcaService';
import { ModeloService } from '../../../../core/services/ModeloService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DroneImagemCropDialogComponent } from '../drone-imagem-crop-dialog/drone-imagem-crop-dialog';
import { DroneForm } from './drone-form';

describe('DroneForm - Fotos, Recorte e Prévia na Loja', () => {
  let component: DroneForm;
  let fixture: ComponentFixture<DroneForm>;
  let routeData: { drone?: Drone };
  let droneServiceMock: {
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    uploadImagem: ReturnType<typeof vi.fn>;
    excluirImagem: ReturnType<typeof vi.fn>;
    obterUrlImagem: ReturnType<typeof vi.fn>;
  };
  let dialogMock: { open: ReturnType<typeof vi.fn> };
  let snackBarMock: { open: ReturnType<typeof vi.fn> };
  let router: Router;
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.fn>;

  const marcasMock: Marca[] = [{ id: 1, nome: 'DJI' }];
  const modelosMock: Modelo[] = [{ id: 10, nome: 'Mavic 3 Pro', marcaId: 1 }];
  const camerasMock: Camera[] = [
    {
      id: 3,
      marcaId: 1,
      modeloId: 10,
      marca: marcasMock[0],
      modelo: modelosMock[0],
      resolucao: '5.1K',
      zoom: 3,
      estabilizacao: true,
      fps: '60',
    },
  ];
  const fornecedoresMock: Fornecedor[] = [
    {
      id: 2,
      nome: 'Aero Brasil Ltda',
      cnpj: '12.345.678/0001-90',
      email: 'contato@aerobrasil.com',
      telefone: '(63) 99999-8888',
      ativo: true,
      endereco: {
        id: 1,
        cep: '77001-090',
        rua: 'Av. Principal',
        bairro: 'Centro',
        cidade: { nome: 'Palmas', estado: { nome: 'TO' } },
      },
    },
  ];

  const imagemSalvaInicial: DroneImagem = {
    id: 50,
    caminho: '/drones/imagens/50/arquivo',
    principal: true,
    ordem: 2,
  };

  const criarDroneExistente = (imagens: DroneImagem[] = [imagemSalvaInicial]): Drone => ({
    id: 7,
    nome: 'DJI Mavic 3 Pro',
    marca: marcasMock[0],
    modelo: modelosMock[0],
    preco: 14500,
    quantidadeDisponivel: 8,
    ativa: true,
    tempoVooPratico: 43,
    pesoDecolagem: 958,
    altitudeMaxima: 6000,
    velocidadeMaxima: 75,
    alcanceTransmissao: 15000,
    possuiCamera: true,
    quantidadeMotores: 4,
    comControleRemoto: true,
    controladoPorAplicativo: true,
    quantidadeBaterias: 3,
    duracaoBateria: '43 min',
    frequenciaWifi: '5.8 GHz',
    possuiGPS: true,
    camera: camerasMock[0],
    cameraId: 3,
    fornecedorId: 2,
    imagens,
  });

  const criarArquivo = (nome: string, tipo = 'image/webp', tamanhoBytes = 2048): File => {
    const arquivo = new File([new Uint8Array(Math.min(tamanhoBytes, 128))], nome, { type: tipo });
    if (tamanhoBytes !== arquivo.size) {
      Object.defineProperty(arquivo, 'size', { value: tamanhoBytes });
    }
    return arquivo;
  };

  async function inicializar(drone?: Drone): Promise<void> {
    routeData = { drone };

    droneServiceMock = {
      create: vi.fn().mockReturnValue(of(criarDroneExistente([]))),
      update: vi.fn().mockReturnValue(of(criarDroneExistente([]))),
      delete: vi.fn().mockReturnValue(of(undefined)),
      uploadImagem: vi.fn().mockReturnValue(of(criarDroneExistente([imagemSalvaInicial]))),
      excluirImagem: vi.fn().mockReturnValue(of(undefined)),
      obterUrlImagem: vi.fn((img: DroneImagem) => `http://localhost:8080${img.caminho}`),
    };
    dialogMock = {
      open: vi.fn((_component: unknown, config?: { data?: { arquivo?: File } }) => ({
        afterClosed: () =>
          of(
            config?.data?.arquivo
              ? { arquivo: config.data.arquivo, largura: 1, altura: 1 }
              : false,
          ),
      })),
    };
    snackBarMock = { open: vi.fn() };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [DroneForm],
      providers: [
        provideRouter([]),
        { provide: DroneService, useValue: droneServiceMock },
        {
          provide: MarcaService,
          useValue: {
            findAll: vi.fn().mockReturnValue(
              of<PagedResponse<Marca>>({ items: marcasMock, page: 0, pageSize: 100, totalItems: 1, totalPages: 1 }),
            ),
          },
        },
        {
          provide: ModeloService,
          useValue: {
            findByMarca: vi.fn().mockReturnValue(
              of<PagedResponse<Modelo>>({ items: modelosMock, page: 0, pageSize: 100, totalItems: 1, totalPages: 1 }),
            ),
          },
        },
        {
          provide: CameraService,
          useValue: {
            findAll: vi.fn().mockReturnValue(
              of<PagedResponse<Camera>>({ items: camerasMock, page: 0, pageSize: 100, totalItems: 1, totalPages: 1 }),
            ),
          },
        },
        {
          provide: FornecedorService,
          useValue: {
            findAll: vi.fn().mockReturnValue(
              of<PagedResponse<Fornecedor>>({
                items: fornecedoresMock,
                page: 0,
                pageSize: 100,
                totalItems: 1,
                totalPages: 1,
              }),
            ),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: routeData } },
        },
      ],
    })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(MatSnackBar, { useValue: snackBarMock })
      .compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(DroneForm);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function preencherFormularioValido(): Promise<void> {
    component.form.controls['marcaId'].setValue(1);
    fixture.detectChanges();
    await fixture.whenStable();

    component.form.patchValue({
      nome: 'DJI Air 3',
      modeloId: 10,
      preco: 8500,
      quantidadeDisponivel: 10,
      ativa: true,
      tempoVooPratico: 46,
      pesoDecolagem: 720,
      altitudeMaxima: 6000,
      velocidadeMaxima: 75,
      alcanceTransmissao: 20000,
      possuiCamera: true,
      cameraId: 3,
      quantidadeMotores: 4,
      comControleRemoto: true,
      controladoPorAplicativo: true,
      quantidadeBaterias: 2,
      duracaoBateria: '46 min',
      frequenciaWifi: '5.8 GHz',
      possuiGPS: true,
      fornecedorId: 2,
    });
    fixture.detectChanges();
  }

  beforeEach(() => {
    let seq = 0;
    createObjectUrlSpy = vi.fn(() => `blob:http://localhost/form-previa-${++seq}`);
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

  it('valida formato, tamanho máximo de 8 MB e limite de 5 fotos combinando salvas e pendentes', async () => {
    await inicializar();

    component.adicionarArquivos([criarArquivo('manual.pdf', 'application/pdf', 1024)]);
    expect(component.imagensPendentes.length).toBe(0);
    expect(component.mensagemErroImagens).toContain('formato inválido');

    component.adicionarArquivos([criarArquivo('gigante.png', 'image/png', 9 * 1024 * 1024)]);
    expect(component.imagensPendentes.length).toBe(0);
    expect(component.mensagemErroImagens).toContain('8 MB');

    const seisFotos = [1, 2, 3, 4, 5, 6].map((n) => criarArquivo(`foto-${n}.webp`));
    component.adicionarArquivos(seisFotos);
    expect(component.imagensPendentes.length).toBe(5);
    expect(component.vagasRestantesImagens).toBe(0);
    expect(component.mensagemErroImagens).toContain('Limite máximo de 5 fotos');
  });

  it('permite selecionar capa, reordenar, remover revogando URL e atualizar a prévia ao vivo da loja', async () => {
    await inicializar();
    await preencherFormularioValido();

    component.adicionarArquivos([
      criarArquivo('foto-1.webp'),
      criarArquivo('foto-2.png', 'image/png'),
    ]);
    fixture.detectChanges();

    expect(component.imagensPendentes[0].principal).toBe(true);
    expect(component.imagensPendentes[1].principal).toBe(false);

    const preview = fixture.nativeElement.querySelector('app-drone-loja-preview') as HTMLElement;
    expect(preview.textContent).toContain('DJI Air 3');
    expect(preview.textContent).toContain('46 min');
    expect(preview.textContent).toContain('20 km');
    expect((preview.querySelector('article img') as HTMLImageElement).src).toContain('form-previa-1');

    component.definirCapaPendente(component.imagensPendentes[1].idLocal);
    component.moverImagemPendente(component.imagensPendentes[1].idLocal, -1);
    fixture.detectChanges();

    expect(component.imagensPendentes[0].arquivo.name).toBe('foto-2.png');
    expect(component.imagensPendentes[0].principal).toBe(true);
    expect((preview.querySelector('article img') as HTMLImageElement).src).toContain('form-previa-2');

    const idPrimeira = component.imagensPendentes[0].idLocal;
    component.removerImagemPendente(idPrimeira);
    fixture.detectChanges();

    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/form-previa-2');
    expect(component.imagensPendentes.length).toBe(1);
    expect(component.imagensPendentes[0].principal).toBe(true);
  });

  it('só adiciona a imagem à fila após confirmar o recorte inicial quadrado', async () => {
    await inicializar();

    const original = criarArquivo('foto-original.png', 'image/png');
    const recortada = criarArquivo('foto-original.png', 'image/png', 1024);
    const recorteEmEspera = new Subject<
      { arquivo: File; largura: number; altura: number } | undefined
    >();
    dialogMock.open.mockReturnValueOnce({ afterClosed: () => recorteEmEspera });

    component.adicionarArquivos([original]);
    fixture.detectChanges();

    expect(dialogMock.open).toHaveBeenCalledWith(
      DroneImagemCropDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ arquivo: original, proporcaoInicial: '1:1' }),
      }),
    );
    expect(component.imagensPendentes).toHaveLength(0);

    recorteEmEspera.next({ arquivo: recortada, largura: 480, altura: 480 });
    recorteEmEspera.complete();
    fixture.detectChanges();

    expect(component.imagensPendentes).toHaveLength(1);
    expect(component.imagensPendentes[0].arquivo).toBe(recortada);
    expect(component.imagensPendentes[0].principal).toBe(true);
  });

  it('abre diálogo de recorte, substitui o arquivo na fila e envia a foto recortada ao salvar', async () => {
    await inicializar();
    await preencherFormularioValido();

    const original = criarArquivo('bruta.png', 'image/png', 4096);
    const recortada = criarArquivo('bruta.png', 'image/png', 1024);

    component.adicionarArquivos([original]);
    fixture.detectChanges();

    dialogMock.open.mockReturnValueOnce({
      afterClosed: () => of({ arquivo: recortada, largura: 800, altura: 600 }),
    });
    droneServiceMock.create.mockReturnValueOnce(of({ ...criarDroneExistente([]), id: 42 }));

    component.abrirRecorteImagemPendente(component.imagensPendentes[0]);
    fixture.detectChanges();

    expect(dialogMock.open).toHaveBeenCalledWith(
      DroneImagemCropDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ arquivo: original, nomeDrone: 'DJI Air 3' }),
      }),
    );
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/form-previa-1');
    expect(component.imagensPendentes[0].arquivo).toBe(recortada);
    expect(component.imagensPendentes[0].previewUrl).toBe('blob:http://localhost/form-previa-2');

    component.salvar();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(droneServiceMock.create).toHaveBeenCalledTimes(1);
    expect(droneServiceMock.uploadImagem).toHaveBeenCalledWith(42, recortada, true, 0);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/drones']);
  });

  it('envia fotos sequencialmente após criar o drone e evita duplicação em falha parcial', async () => {
    await inicializar();
    await preencherFormularioValido();

    const foto1 = criarArquivo('capa.webp');
    const foto2 = criarArquivo('lateral.webp');
    component.adicionarArquivos([foto1, foto2]);

    droneServiceMock.create.mockReturnValueOnce(of({ ...criarDroneExistente([]), id: 99 }));
    droneServiceMock.uploadImagem
      .mockReturnValueOnce(of(criarDroneExistente([{ id: 1, caminho: '/drones/imagens/1/arquivo', principal: true, ordem: 0 }])))
      .mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status: 500, error: { detail: 'Falha temporária no S3.' } }),
        ),
      );

    component.salvar();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(droneServiceMock.create).toHaveBeenCalledTimes(1);
    expect(droneServiceMock.uploadImagem).toHaveBeenNthCalledWith(1, 99, foto1, true, 0);
    expect(droneServiceMock.uploadImagem).toHaveBeenNthCalledWith(2, 99, foto2, false, 1);

    // O drone já recebeu id=99 e somente foto2 permanece pendente sem navegar
    expect(component.form.controls['id'].value).toBe(99);
    expect(component.imagensPendentes.map((p) => p.arquivo)).toEqual([foto2]);
    expect(component.mensagemErroImagens).toContain('Falha temporária no S3.');
    expect(router.navigate).not.toHaveBeenCalled();

    // Na retentativa, deve chamar update(99, ...) e enviar somente a foto2 com ordem 1
    droneServiceMock.uploadImagem.mockReturnValueOnce(
      of(criarDroneExistente([imagemSalvaInicial])),
    );

    component.salvar();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(droneServiceMock.create).toHaveBeenCalledTimes(1);
    expect(droneServiceMock.update).toHaveBeenCalledWith(99, expect.objectContaining({ id: 99 }));
    expect(droneServiceMock.uploadImagem).toHaveBeenNthCalledWith(3, 99, foto2, false, 1);
    expect(snackBarMock.open).toHaveBeenCalledWith('Drone e fotos salvos com sucesso!', 'Ok', expect.any(Object));
    expect(router.navigate).toHaveBeenCalledWith(['/admin/drones']);
  });

  it('em edição calcula ordem após imagens salvas, permite excluir salva e revoga URLs ao destruir', async () => {
    await inicializar(criarDroneExistente([imagemSalvaInicial]));

    const novaFoto = criarArquivo('detalhe.png', 'image/png');
    component.adicionarArquivos([novaFoto]);
    fixture.detectChanges();

    // Como já existe capa salva, nova foto entra sem principal e vaga cai para 3
    expect(component.imagensPendentes[0].principal).toBe(false);
    expect(component.vagasRestantesImagens).toBe(3);

    dialogMock.open.mockReturnValueOnce({ afterClosed: () => of(true) });
    component.excluirImagemSalva(imagemSalvaInicial);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(dialogMock.open).toHaveBeenCalledWith(ConfirmDialogComponent, expect.any(Object));
    expect(droneServiceMock.excluirImagem).toHaveBeenCalledWith(7, 50);
    expect(component.imagensSalvas.length).toBe(0);
    // Ao ficar sem capa salva, a primeira pendente é promovida a principal
    expect(component.imagensPendentes[0].principal).toBe(true);

    fixture.destroy();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/form-previa-1');
  });
});
