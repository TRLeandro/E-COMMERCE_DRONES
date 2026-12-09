import { CommonModule, Location } from '@angular/common';
import { STEPPER_GLOBAL_OPTIONS } from '@angular/cdk/stepper';
import { ChangeDetectorRef, Component, DestroyRef, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, concatMap, from, last, tap } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatButtonModule } from '@angular/material/button';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { DroneService } from '../../../../core/services/DroneService';
import { CameraService } from '../../../../core/services/CameraService';
import { FornecedorService } from '../../../../core/services/FornecedorService';
import { MarcaService } from '../../../../core/services/MarcaService';
import { ModeloService } from '../../../../core/services/ModeloService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';

import { Camera } from '../../../../core/models/camera/Camera';
import { Drone, DroneImagem } from '../../../../core/models/drone/Drone';
import { Fornecedor } from '../../../../core/models/fornecedor/FornecedorRequest';
import { Marca } from '../../../../core/models/marca/Marca';
import { Modelo } from '../../../../core/models/modelo/Modelo';
import { MatStep, MatStepper, MatStepperModule } from '@angular/material/stepper';
import {
  DroneImagemCropDialogComponent,
  DroneImagemCropDialogData,
  ResultadoRecorteImagem,
} from '../drone-imagem-crop-dialog/drone-imagem-crop-dialog';
import {
  DroneLojaPreviewComponent,
  PreviewLojaImagem,
} from '../drone-loja-preview/drone-loja-preview';

const MAXIMO_DE_IMAGENS = 5;
const TAMANHO_MAXIMO_IMAGEM = 8 * 1024 * 1024;
const TIPOS_DE_IMAGEM = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

export interface ImagemPendenteCadastro {
  idLocal: string;
  arquivo: File;
  previewUrl: string;
  principal: boolean;
}


@Component({

  imports: [
    CommonModule,
    ReactiveFormsModule,
    AdminPageHeader,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatIconModule,
    MatSnackBarModule,
    MatCheckboxModule,
    MatDialogModule,
    MatStepperModule,
    DroneLojaPreviewComponent,
  ],
  providers: [{ provide: STEPPER_GLOBAL_OPTIONS, useValue: { showError: true } }],
  selector: 'app-drone-form',
  styleUrl: './drone-form.css',
  templateUrl: './drone-form.html',

})
export class DroneForm implements OnInit, OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly form: FormGroup;
  readonly maxImagens = MAXIMO_DE_IMAGENS;
  readonly etapasMeta: readonly { indice: number; titulo: string; campos: readonly string[] }[] = [
    {
      indice: 0,
      titulo: 'Informações básicas',
      campos: ['nome', 'marcaId', 'modeloId', 'preco', 'quantidadeDisponivel', 'fornecedorId'],
    },
    {
      indice: 1,
      titulo: 'Desempenho de voo',
      campos: ['tempoVooPratico', 'pesoDecolagem', 'altitudeMaxima', 'velocidadeMaxima', 'alcanceTransmissao'],
    },
    {
      indice: 2,
      titulo: 'Componentes',
      campos: ['possuiCamera', 'cameraId', 'quantidadeMotores', 'quantidadeBaterias', 'duracaoBateria', 'frequenciaWifi'],
    },
    {
      indice: 3,
      titulo: 'Fotos e prévia',
      campos: [],
    },
    {
      indice: 4,
      titulo: 'Recursos e revisão',
      campos: ['possuiGPS', 'comControleRemoto', 'controladoPorAplicativo', 'ativa'],
    },
  ];
  readonly stepControls: NonNullable<MatStep['stepControl']>[];
  cameras: Camera[] = [];
  fornecedores: Fornecedor[] = [];
  marcas: Marca[] = [];
  modelos: Modelo[] = [];
  imagensSalvas: DroneImagem[] = [];
  imagensPendentes: ImagemPendenteCadastro[] = [];
  arrastandoArquivos = false;
  processandoRecortes = false;
  mensagemErroImagens = '';
  imagemExcluindoId: number | null = null;
  progressoUpload: { atual: number; total: number } | null = null;
  droneEditando: Drone | null = null;
  salvando = false;
  private proximoIdLocal = 1;
  private modelosSub?: Subscription;
  private readonly location = inject(Location);

  constructor(

    private fb: FormBuilder,
    private droneService: DroneService,
    private cameraService: CameraService,
    private fornecedorService: FornecedorService,
    private marcaService: MarcaService,
    private modeloService: ModeloService,
    private activatedRoute: ActivatedRoute,
    private snack: MatSnackBar,
    private router: Router,
    private dialog: MatDialog

  ) {

    this.form = this.fb.group({

      id: [null],
      nome: ['', [Validators.required, Validators.pattern(/\S/), Validators.minLength(2), Validators.maxLength(100)]],
      marcaId: [null, [Validators.required]],
      modeloId: [{ value: null, disabled: true }, [Validators.required]],
      preco: [0, [Validators.required, Validators.min(0)]],
      quantidadeDisponivel: [0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
      ativa: [true],
      tempoVooPratico: [0, [Validators.required, Validators.min(1)]],
      pesoDecolagem: [0, [Validators.required, Validators.min(1)]],
      altitudeMaxima: [0, [Validators.required, Validators.min(1)]],
      velocidadeMaxima: [0, [Validators.required, Validators.min(1)]],
      alcanceTransmissao: [0, [Validators.required, Validators.min(1)]],
      possuiCamera: [false],
      quantidadeMotores: [0, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
      comControleRemoto: [false],
      controladoPorAplicativo: [false],
      quantidadeBaterias: [0, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
      duracaoBateria: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
      frequenciaWifi: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
      possuiGPS: [false],
      cameraId: [null],
      fornecedorId: [null, Validators.required]

    });

    this.stepControls = this.etapasMeta.map((etapa) => this.criarStepControl(etapa.campos));

  }


  ngOnInit(): void {
    const possuiCameraControl = this.form.controls['possuiCamera'];
    const cameraIdControl = this.form.controls['cameraId'];
    const atualizarValidacaoCamera = (possuiCamera: boolean | null) => {
      const ativo = Boolean(possuiCamera);
      cameraIdControl.setValidators(ativo ? Validators.required : null);
      if (!ativo && cameraIdControl.value !== null) {
        cameraIdControl.setValue(null, { emitEvent: false });
      }
      cameraIdControl.updateValueAndValidity({ emitEvent: false });
    };

    possuiCameraControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(atualizarValidacaoCamera);
    atualizarValidacaoCamera(possuiCameraControl.value);

    const marcaIdControl = this.form.controls['marcaId'];
    const modeloIdControl = this.form.controls['modeloId'];

    marcaIdControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((marcaId: number | null) => {
        modeloIdControl.setValue(null, { emitEvent: false });
        if (marcaId) {
          modeloIdControl.enable({ emitEvent: false });
          this.carregarModelosPorMarca(marcaId);
        } else {
          this.modelosSub?.unsubscribe();
          this.modelos = [];
          modeloIdControl.disable({ emitEvent: false });
          this.cdr.markForCheck();
        }
      });

    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cdr.markForCheck());

    this.carregarMarcas();
    this.carregarCameras();
    this.carregarFornecedores();

    const drone = this.activatedRoute.snapshot.data['drone'] as Drone | undefined;

    if (drone) {
      this.droneEditando = drone;
      this.imagensSalvas = [...(drone.imagens ?? [])].sort((a, b) => a.ordem - b.ordem);
      const marcaIdInicial = drone.marca?.id ?? null;
      const modeloIdInicial = drone.modelo?.id ?? null;

      this.form.patchValue(
        {
          ...drone,
          marcaId: marcaIdInicial,
          cameraId: drone.camera?.id ?? drone.cameraId ?? null,
        },
        { emitEvent: false }
      );
      atualizarValidacaoCamera(Boolean(drone.possuiCamera));

      if (marcaIdInicial) {
        modeloIdControl.enable({ emitEvent: false });
        this.carregarModelosPorMarca(marcaIdInicial, modeloIdInicial);
      }
    }
  }

  ngOnDestroy(): void {
    for (const item of this.imagensPendentes) {
      this.revogarPreviewUrl(item.previewUrl);
    }
    this.imagensPendentes = [];
  }

  get totalImagens(): number {
    return this.imagensSalvas.length + this.imagensPendentes.length;
  }

  get vagasRestantesImagens(): number {
    return Math.max(0, MAXIMO_DE_IMAGENS - this.totalImagens);
  }

  get nomeMarcaSelecionada(): string {
    const marcaId = this.form.controls['marcaId'].value;
    return this.marcas.find((m) => m.id === marcaId)?.nome ?? this.droneEditando?.marca?.nome ?? '';
  }

  get nomeModeloSelecionado(): string {
    const modeloId = this.form.controls['modeloId'].value;
    return this.modelos.find((m) => m.id === modeloId)?.nome ?? this.droneEditando?.modelo?.nome ?? '';
  }

  get imagensPreviaLoja(): PreviewLojaImagem[] {
    const nomeAtual = (this.form.controls['nome'].value as string) || 'Drone';
    const haCapaPendente = this.imagensPendentes.some((item) => item.principal);

    const salvas: PreviewLojaImagem[] = [...this.imagensSalvas]
      .sort((a, b) => a.ordem - b.ordem)
      .map((imagem, indice) => ({
        chave: `salva-${imagem.id}`,
        url: this.obterUrlImagemSalva(imagem),
        alt: `${nomeAtual} - foto salva ${indice + 1}`,
        principal: imagem.principal && !haCapaPendente,
        nova: false,
      }));

    const pendentes: PreviewLojaImagem[] = this.imagensPendentes.map((item, indice) => ({
      chave: `nova-${item.idLocal}`,
      url: item.previewUrl,
      alt: `${nomeAtual} - nova foto ${indice + 1}`,
      principal: item.principal,
      nova: true,
      nomeArquivo: item.arquivo.name,
      tamanhoBytes: item.arquivo.size,
    }));

    return [...salvas, ...pendentes];
  }

  aoSelecionarArquivos(evento: Event): void {
    const input = evento.target as HTMLInputElement | null;
    const arquivos = input?.files ? Array.from(input.files) : [];
    if (input) {
      input.value = '';
    }
    if (arquivos.length > 0) {
      this.adicionarArquivos(arquivos);
    }
  }

  aoArrastarSobre(evento: DragEvent): void {
    evento.preventDefault();
    if (this.salvando || this.processandoRecortes || this.totalImagens >= MAXIMO_DE_IMAGENS) {
      return;
    }
    this.arrastandoArquivos = true;
    this.cdr.markForCheck();
  }

  aoSairDaAreaDeUpload(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastandoArquivos = false;
    this.cdr.markForCheck();
  }

  aoSoltarArquivos(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastandoArquivos = false;
    if (this.salvando || this.processandoRecortes) {
      this.cdr.markForCheck();
      return;
    }
    const arquivos = evento.dataTransfer?.files ? Array.from(evento.dataTransfer.files) : [];
    this.adicionarArquivos(arquivos);
  }

  adicionarArquivos(arquivos: File[]): void {
    this.mensagemErroImagens = '';
    if (this.salvando || this.processandoRecortes) {
      this.mensagemErroImagens = 'Aguarde a conclusão do recorte atual antes de adicionar outras fotos.';
      this.cdr.markForCheck();
      return;
    }
    if (arquivos.length === 0) {
      this.cdr.markForCheck();
      return;
    }

    const erros: string[] = [];
    const arquivosValidos: File[] = [];
    let vagasReservadas = this.vagasRestantesImagens;
    for (const arquivo of arquivos) {
      if (vagasReservadas <= 0) {
        erros.push(`Limite máximo de ${MAXIMO_DE_IMAGENS} fotos por drone atingido.`);
        break;
      }
      if (!TIPOS_DE_IMAGEM.includes(arquivo.type)) {
        erros.push(`"${arquivo.name}" tem formato inválido. Use JPEG, PNG, GIF ou WebP.`);
        continue;
      }
      if (arquivo.size > TAMANHO_MAXIMO_IMAGEM) {
        erros.push(`"${arquivo.name}" excede o tamanho máximo de 8 MB.`);
        continue;
      }

      arquivosValidos.push(arquivo);
      vagasReservadas--;
    }

    this.mensagemErroImagens = erros[0] ?? '';
    if (arquivosValidos.length === 0) {
      this.cdr.markForCheck();
      return;
    }

    this.processandoRecortes = true;
    this.cdr.markForCheck();

    from(arquivosValidos)
      .pipe(
        concatMap((arquivo) => {
          const dialogRef = this.dialog.open<
            DroneImagemCropDialogComponent,
            DroneImagemCropDialogData,
            ResultadoRecorteImagem
          >(DroneImagemCropDialogComponent, {
            width: 'min(94vw, 820px)',
            maxWidth: '94vw',
            data: {
              arquivo,
              nomeDrone: (this.form.controls['nome'].value as string) || '',
              proporcaoInicial: '1:1',
            },
          });

          return dialogRef
            .afterClosed()
            .pipe(tap((resultado) => this.adicionarImagemRecortada(resultado)));
        }),
        last(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.processandoRecortes = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.processandoRecortes = false;
          this.mensagemErroImagens = 'Não foi possível abrir o editor de recorte. Tente novamente.';
          this.cdr.markForCheck();
        },
      });
  }

  definirCapaPendente(idLocal: string): void {
    this.imagensPendentes = this.imagensPendentes.map((item) => ({
      ...item,
      principal: item.idLocal === idLocal,
    }));
    this.cdr.markForCheck();
  }

  moverImagemPendente(idLocal: string, direcao: -1 | 1): void {
    const indice = this.imagensPendentes.findIndex((item) => item.idLocal === idLocal);
    const destino = indice + direcao;
    if (indice < 0 || destino < 0 || destino >= this.imagensPendentes.length) {
      return;
    }

    const copia = [...this.imagensPendentes];
    const [movido] = copia.splice(indice, 1);
    copia.splice(destino, 0, movido);
    this.imagensPendentes = copia;
    this.cdr.markForCheck();
  }

  removerImagemPendente(idLocal: string): void {
    const alvo = this.imagensPendentes.find((item) => item.idLocal === idLocal);
    if (!alvo) {
      return;
    }

    this.revogarPreviewUrl(alvo.previewUrl);
    this.imagensPendentes = this.imagensPendentes.filter((item) => item.idLocal !== idLocal);

    const aindaTemCapa =
      this.imagensSalvas.some((img) => img.principal) ||
      this.imagensPendentes.some((item) => item.principal);

    if (!aindaTemCapa && this.imagensPendentes.length > 0) {
      this.imagensPendentes = this.imagensPendentes.map((item, indice) => ({
        ...item,
        principal: indice === 0,
      }));
    }

    this.mensagemErroImagens = '';
    this.cdr.markForCheck();
  }

  abrirRecorteImagemPendente(item: ImagemPendenteCadastro): void {
    if (this.salvando) {
      return;
    }

    const dialogRef = this.dialog.open(DroneImagemCropDialogComponent, {
      width: 'min(94vw, 820px)',
      maxWidth: '94vw',
      data: {
        arquivo: item.arquivo,
        nomeDrone: (this.form.controls['nome'].value as string) || '',
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((resultado?: ResultadoRecorteImagem) => {
        if (!resultado?.arquivo) {
          return;
        }

        const novaUrl = this.criarPreviewUrl(resultado.arquivo);
        if (!novaUrl) {
          this.mensagemErroImagens = 'Não foi possível atualizar a prévia após o recorte.';
          this.cdr.markForCheck();
          return;
        }

        this.revogarPreviewUrl(item.previewUrl);
        this.imagensPendentes = this.imagensPendentes.map((atual) =>
          atual.idLocal === item.idLocal
            ? { ...atual, arquivo: resultado.arquivo, previewUrl: novaUrl }
            : atual,
        );
        this.mensagemErroImagens = '';
        this.cdr.markForCheck();
      });
  }

  private adicionarImagemRecortada(resultado?: ResultadoRecorteImagem): void {
    if (!resultado?.arquivo) {
      return;
    }

    const previewUrl = this.criarPreviewUrl(resultado.arquivo);
    if (!previewUrl) {
      this.mensagemErroImagens = `Não foi possível gerar a prévia de "${resultado.arquivo.name}".`;
      return;
    }

    const jaTemCapa =
      this.imagensSalvas.some((img) => img.principal) ||
      this.imagensPendentes.some((item) => item.principal);

    this.imagensPendentes = [
      ...this.imagensPendentes,
      {
        idLocal: `img-${this.proximoIdLocal++}`,
        arquivo: resultado.arquivo,
        previewUrl,
        principal: !jaTemCapa,
      },
    ];
  }

  excluirImagemSalva(imagem: DroneImagem): void {
    const droneId = this.form.controls['id'].value as number | null;
    if (!droneId || this.salvando || this.imagemExcluindoId !== null) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        titulo: 'Remover imagem',
        mensagem: 'Deseja realmente remover esta imagem do drone?',
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado) => {
        if (!confirmado || this.imagemExcluindoId !== null) {
          return;
        }

        this.imagemExcluindoId = imagem.id;
        this.mensagemErroImagens = '';
        this.cdr.markForCheck();

        this.droneService
          .excluirImagem(droneId, imagem.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.imagensSalvas = this.imagensSalvas.filter((atual) => atual.id !== imagem.id);
              const aindaTemCapa =
                this.imagensSalvas.some((img) => img.principal) ||
                this.imagensPendentes.some((item) => item.principal);
              if (!aindaTemCapa && this.imagensPendentes.length > 0) {
                this.imagensPendentes = this.imagensPendentes.map((item, indice) => ({
                  ...item,
                  principal: indice === 0,
                }));
              }
              this.imagemExcluindoId = null;
              this.cdr.markForCheck();
            },
            error: (error) => {
              console.error('Erro ao excluir imagem do drone:', error);
              this.mensagemErroImagens = 'Não foi possível remover a imagem salva. Tente novamente.';
              this.imagemExcluindoId = null;
              this.cdr.markForCheck();
            },
          });
      });
  }

  obterUrlImagemSalva(imagem: DroneImagem): string {
    return this.droneService.obterUrlImagem?.(imagem) ?? imagem.caminho;
  }

  formatarTamanhoArquivo(bytes: number): string {
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }


  carregarMarcas(): void {
    this.marcaService
      .findAll(0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.marcas = response.items;
          this.cdr.markForCheck();
        },
        error: (error) => {
          console.error('Erro ao carregar marcas:', error);
          this.exibirMensagem('Erro ao carregar as marcas.');
          this.cdr.markForCheck();
        }
      });
  }

  carregarModelosPorMarca(marcaId: number, modeloSelecionadoId?: number | null): void {
    this.modelosSub?.unsubscribe();
    this.modelosSub = this.modeloService
      .findByMarca(marcaId, 0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.modelos = response.items;
          if (modeloSelecionadoId) {
            const pertence = this.modelos.some((m) => m.id === modeloSelecionadoId);
            if (pertence) {
              this.form.controls['modeloId'].setValue(modeloSelecionadoId, { emitEvent: false });
            }
          }
          this.cdr.markForCheck();
        },
        error: (error) => {
          console.error('Erro ao carregar modelos da marca:', error);
          this.modelos = [];
          this.exibirMensagem('Erro ao carregar os modelos da marca selecionada.');
          this.cdr.markForCheck();
        }
      });
  }

  carregarCameras(): void {
    this.cameraService
      .findAll(0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.cameras = response.items;
          this.cdr.markForCheck();
        },
        error: (error) => {
          console.error('Erro ao carregar câmeras:', error);
          this.exibirMensagem('Erro ao carregar as câmeras.');
          this.cdr.markForCheck();
        }
      });
  }

  carregarFornecedores(): void {
    this.fornecedorService
      .findAll(0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.fornecedores = response.items;
          this.cdr.markForCheck();
        },

        error: (error) => {
          console.error('Erro ao carregar fornecedores:', error);
          this.exibirMensagem('Erro ao carregar os fornecedores.');
          this.cdr.markForCheck();
        }
      });
  }

   salvar(): void {
    if (this.salvando) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.markForCheck();
      this.exibirMensagem('Revise os campos destacados antes de salvar.');
      return;
    }

    const drone = this.form.getRawValue();
    const modeloEscolhido = this.modelos.find((m) => m.id === drone.modeloId);
    const marcaDoModelo = modeloEscolhido?.marcaId ?? modeloEscolhido?.marca?.id;
    if (!modeloEscolhido || marcaDoModelo !== drone.marcaId) {
      this.form.controls['modeloId'].setErrors({ marcaIncompativel: true });
      this.form.controls['modeloId'].markAsTouched();
      this.cdr.markForCheck();
      this.exibirMensagem('O modelo selecionado deve pertencer à marca escolhida.');
      return;
    }

    this.salvando = true;
    this.cdr.markForCheck();

    const resultado = drone.id
      ? this.droneService.update(drone.id, drone)
      : this.droneService.create(drone);

    resultado.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (droneSalvo) => {
        if (this.imagensPendentes.length === 0) {
          this.salvando = false;
          this.cdr.markForCheck();
          this.exibirMensagem('Drone salvo com sucesso!');
          this.router.navigate(['/admin/drones']);
          return;
        }

        const droneId = drone.id ?? droneSalvo?.id;
        if (!droneId) {
          this.salvando = false;
          this.mensagemErroImagens = 'Não foi possível identificar o drone salvo para enviar as fotos.';
          this.cdr.markForCheck();
          this.exibirMensagem('Erro ao enviar as fotos do drone.');
          return;
        }

        if (!drone.id) {
          this.form.controls['id'].setValue(droneId, { emitEvent: false });
          this.droneEditando = droneSalvo ?? null;
        }

        this.enviarImagensPendentes(droneId);
      },
      error: (error) => {
        this.salvando = false;
        this.progressoUpload = null;
        this.cdr.markForCheck();
        console.error('Erro ao salvar drone:', error);
        this.exibirMensagem('Erro ao salvar o drone.');
      }
    });
  }

  private enviarImagensPendentes(droneId: number): void {
    const fila = [...this.imagensPendentes];
    const ordemBase =
      this.imagensSalvas.length > 0
        ? Math.max(...this.imagensSalvas.map((imagem) => imagem.ordem)) + 1
        : 0;

    from(fila)
      .pipe(
        concatMap((item, indice) => {
          this.progressoUpload = { atual: indice + 1, total: fila.length };
          this.cdr.markForCheck();
          return this.droneService.uploadImagem(droneId, item.arquivo, item.principal, ordemBase + indice).pipe(
            tap((droneAtualizado) => {
              this.revogarPreviewUrl(item.previewUrl);
              this.imagensPendentes = this.imagensPendentes.filter((p) => p.idLocal !== item.idLocal);
              if (droneAtualizado?.imagens) {
                this.imagensSalvas = [...droneAtualizado.imagens].sort((a, b) => a.ordem - b.ordem);
              }
              this.cdr.markForCheck();
            }),
          );
        }),
        last(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.salvando = false;
          this.progressoUpload = null;
          this.mensagemErroImagens = '';
          this.cdr.markForCheck();
          this.exibirMensagem('Drone e fotos salvos com sucesso!');
          this.router.navigate(['/admin/drones']);
        },
        error: (error) => {
          console.error('Erro ao enviar imagens do drone:', error);
          this.salvando = false;
          this.progressoUpload = null;
          this.mensagemErroImagens =
            error?.error?.detail ||
            error?.error?.mensagem ||
            error?.error?.message ||
            'Não foi possível enviar todas as fotos. Revise e clique em "Salvar drone" novamente.';
          this.cdr.markForCheck();
          this.exibirMensagem('Drone salvo, mas houve erro ao enviar uma ou mais fotos.');
        },
      });
  }

  private criarPreviewUrl(arquivo: File): string {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(arquivo);
    }
    return '';
  }

  private revogarPreviewUrl(url: string): void {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }


  excluir(): void {
    const drone = this.form.value;
    if (!drone.id) {
      return;

    }
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        titulo: 'Excluir Drone',
        mensagem: `Deseja realmente excluir o drone "${drone.nome}"?`
      }
    });
    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado) => {
        if (!confirmado) {
          return;
        }

        this.droneService
          .delete(drone.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.exibirMensagem('Drone excluído com sucesso!');
              this.router.navigate(['/admin/drones']);
            },
            error: (error) => {
              this.exibirMensagem('Erro ao excluir o drone.');
              console.log('Erro ao excluir o drone:', error);
            }
          });

      });

  }


  exibirMensagem(mensagem: string): void {
    this.snack.open(mensagem, 'Ok', {
      duration: 2500,
      horizontalPosition: 'center',
      verticalPosition: 'top',

    });
  }

  voltar(): void {

    this.location.back();

  }

  etapaCompleta(indice: number): boolean {
    const etapa = this.etapasMeta[indice];
    if (!etapa) return false;
    return etapa.campos.every((campo) => !this.form.controls[campo]?.invalid);
  }

  etapaTemErro(indice: number): boolean {
    const etapa = this.etapasMeta[indice];
    if (!etapa) return false;
    return etapa.campos.some((campo) => {
      const ctrl = this.form.controls[campo];
      return Boolean(ctrl && ctrl.invalid && ctrl.touched);
    });
  }

  etapasInvalidas(): readonly { indice: number; titulo: string }[] {
    return this.etapasMeta
      .filter((etapa) => etapa.campos.some((campo) => Boolean(this.form.controls[campo]?.invalid)))
      .map(({ indice, titulo }) => ({ indice, titulo }));
  }

  avancarEtapa(stepper: MatStepper, indice: number): void {
    const etapa = this.etapasMeta[indice];
    if (etapa) {
      for (const campo of etapa.campos) {
        this.form.controls[campo]?.markAsTouched();
      }
      this.cdr.markForCheck();
      if (!this.etapaCompleta(indice)) {
        this.exibirMensagem('Revise os campos destacados desta etapa antes de continuar.');
      }
    }
    stepper.next();
  }

  irParaEtapa(stepper: MatStepper, indice: number): void {
    stepper.selectedIndex = indice;
    this.cdr.markForCheck();
  }

  private criarStepControl(campos: readonly string[]): NonNullable<MatStep['stepControl']> {
    const form = this.form;
    return (() => ({
      valid: () => campos.every((nome) => !form.controls[nome]?.invalid),
      invalid: () => campos.some((nome) => Boolean(form.controls[nome]?.invalid)),
      pending: () => campos.some((nome) => Boolean(form.controls[nome]?.pending)),
      reset: () => {
        for (const nome of campos) {
          form.controls[nome]?.reset();
        }
      },
    })) as unknown as NonNullable<MatStep['stepControl']>;
  }

}
