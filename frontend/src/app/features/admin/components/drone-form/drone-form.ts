import { CommonModule, Location } from '@angular/common';
import { STEPPER_GLOBAL_OPTIONS } from '@angular/cdk/stepper';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatButtonModule } from '@angular/material/button';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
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
import { Fornecedor } from '../../../../core/models/fornecedor/FornecedorRequest';
import { Marca } from '../../../../core/models/marca/Marca';
import { Modelo } from '../../../../core/models/modelo/Modelo';
import { MatStep, MatStepper, MatStepperModule } from '@angular/material/stepper';


@Component({

  imports: [
    CommonModule,
    ReactiveFormsModule,
    AdminPageHeader,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSelectModule,
    MatIconModule,
    MatSnackBarModule,
    MatCheckboxModule,
    MatDialogModule,
    MatStepperModule,
  ],
  providers: [{ provide: STEPPER_GLOBAL_OPTIONS, useValue: { showError: true } }],
  selector: 'app-drone-form',
  styleUrl: './drone-form.css',
  templateUrl: './drone-form.html',

})
export class DroneForm implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly form: FormGroup;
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
      titulo: 'Recursos e revisão',
      campos: ['possuiGPS', 'comControleRemoto', 'controladoPorAplicativo', 'ativa'],
    },
  ];
  readonly stepControls: NonNullable<MatStep['stepControl']>[];
  cameras: Camera[] = [];
  fornecedores: Fornecedor[] = [];
  marcas: Marca[] = [];
  modelos: Modelo[] = [];
  salvando = false;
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

    this.carregarMarcas();
    this.carregarCameras();
    this.carregarFornecedores();

    const drone = this.activatedRoute.snapshot.data['drone'];

    if (drone) {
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
      next: () => {
        this.salvando = false;
        this.cdr.markForCheck();
        this.exibirMensagem('Drone salvo com sucesso!');
        this.router.navigate(['/admin/drones']);
      },
      error: (error) => {
        this.salvando = false;
        this.cdr.markForCheck();
        console.error('Erro ao salvar drone:', error);
        this.exibirMensagem('Erro ao salvar o drone.');
      }
    });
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
