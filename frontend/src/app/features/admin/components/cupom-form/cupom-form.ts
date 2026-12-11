import { Location } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { CupomRequest, TipoDescontoCupom } from '../../../../core/models/cupom/Cupom';
import { CupomService } from '../../../../core/services/CupomService';
import { extrairMensagemErroApi } from '../../../../shared/utils/pedido-helpers';
import { backendFormValidators } from '../../../../shared/utils/backend-form-validation';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';

function validarIntervaloCupom(control: AbstractControl): ValidationErrors | null {
  const inicio = control.get('dataInicio')?.value;
  const fim = control.get('dataFim')?.value;
  if (!inicio || !fim) {
    return null;
  }
  return new Date(fim) > new Date(inicio) ? null : { intervaloInvalido: true };
}

@Component({
  selector: 'app-cupom-form',
  standalone: true,
  imports: [
    AdminPageHeader,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSnackBarModule,
    ReactiveFormsModule,
  ],
  templateUrl: './cupom-form.html',
})
export class CupomForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly cupomService = inject(CupomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly location = inject(Location);
  private readonly destroyRef = inject(DestroyRef);

  readonly form: FormGroup = this.fb.group(
    {
      id: [null],
      codigo: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(40),
          backendFormValidators.codigoCupom,
        ],
      ],
      descricao: ['', [Validators.maxLength(255)]],
      tipoDesconto: ['PERCENTUAL' as TipoDescontoCupom, [Validators.required]],
      valorDesconto: [10, [Validators.required, Validators.min(0.01), Validators.max(100)]],
      descontoMaximo: [null as number | null, [Validators.min(0.01)]],
      valorMinimoPedido: [null as number | null, [Validators.min(0)]],
      dataInicio: ['', [Validators.required]],
      dataFim: ['', [Validators.required]],
      limiteUsosTotal: [null as number | null, [Validators.min(1)]],
      limiteUsosPorCliente: [null as number | null, [Validators.min(1)]],
      ativo: [true],
    },
    { validators: validarIntervaloCupom },
  );

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erroApi = signal('');
  readonly tipoAtual = signal<TipoDescontoCupom>('PERCENTUAL');

  ngOnInit(): void {
    this.form
      .get('tipoDesconto')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((tipo: TipoDescontoCupom) => {
        this.aplicarRegrasPorTipo(tipo);
      });

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = Number(idParam);
      if (Number.isFinite(id) && id > 0) {
        this.carregarCupom(id);
      }
    }
  }

  private carregarCupom(id: number): void {
    this.carregando.set(true);
    this.cupomService
      .findById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cupom) => {
          this.form.patchValue({
            id: cupom.id,
            codigo: cupom.codigo,
            descricao: cupom.descricao ?? '',
            tipoDesconto: cupom.tipoDesconto,
            valorDesconto: cupom.valorDesconto,
            descontoMaximo: cupom.descontoMaximo,
            valorMinimoPedido: cupom.valorMinimoPedido,
            dataInicio: this.formatarParaDatetimeLocal(cupom.dataInicio),
            dataFim: this.formatarParaDatetimeLocal(cupom.dataFim),
            limiteUsosTotal: cupom.limiteUsosTotal,
            limiteUsosPorCliente: cupom.limiteUsosPorCliente,
            ativo: cupom.ativo,
          });
          this.aplicarRegrasPorTipo(cupom.tipoDesconto, false);
          this.carregando.set(false);
        },
        error: (err: unknown) => {
          this.erroApi.set(extrairMensagemErroApi(err, 'Não foi possível carregar os dados do cupom.'));
          this.carregando.set(false);
        },
      });
  }

  private aplicarRegrasPorTipo(tipo: TipoDescontoCupom, limparIrrelevantes = true): void {
    this.tipoAtual.set(tipo);
    const valorCtrl = this.form.get('valorDesconto');
    const maxCtrl = this.form.get('descontoMaximo');
    if (!valorCtrl || !maxCtrl) {
      return;
    }

    if (tipo === 'FRETE_GRATIS') {
      valorCtrl.clearValidators();
      valorCtrl.setValue(0, { emitEvent: false });
      if (limparIrrelevantes) {
        maxCtrl.setValue(null, { emitEvent: false });
      }
    } else if (tipo === 'PERCENTUAL') {
      valorCtrl.setValidators([Validators.required, Validators.min(0.01), Validators.max(100)]);
    } else {
      valorCtrl.setValidators([Validators.required, Validators.min(0.01)]);
      if (limparIrrelevantes) {
        maxCtrl.setValue(null, { emitEvent: false });
      }
    }
    valorCtrl.updateValueAndValidity({ emitEvent: false });
  }

  salvar(): void {
    if (this.salvando()) {
      return;
    }
    this.erroApi.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: CupomRequest = {
      codigo: String(raw.codigo).trim().toUpperCase(),
      descricao: raw.descricao ? String(raw.descricao).trim() : null,
      tipoDesconto: raw.tipoDesconto,
      valorDesconto: raw.tipoDesconto === 'FRETE_GRATIS' ? 0 : Number(raw.valorDesconto),
      descontoMaximo: raw.tipoDesconto === 'PERCENTUAL' && raw.descontoMaximo ? Number(raw.descontoMaximo) : null,
      valorMinimoPedido: raw.valorMinimoPedido !== null && raw.valorMinimoPedido !== '' ? Number(raw.valorMinimoPedido) : null,
      dataInicio: this.normalizarDataIso(raw.dataInicio),
      dataFim: this.normalizarDataIso(raw.dataFim),
      limiteUsosTotal: raw.limiteUsosTotal ? Number(raw.limiteUsosTotal) : null,
      limiteUsosPorCliente: raw.limiteUsosPorCliente ? Number(raw.limiteUsosPorCliente) : null,
      ativo: Boolean(raw.ativo),
    };

    this.salvando.set(true);
    const requisicao = raw.id
      ? this.cupomService.update(Number(raw.id), payload)
      : this.cupomService.save(payload);

    requisicao.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.snackBar.open(
          raw.id ? 'Cupom atualizado com sucesso!' : 'Cupom criado com sucesso!',
          'Fechar',
          { duration: 3000 },
        );
        void this.router.navigate(['/admin/cupons']);
      },
      error: (err: unknown) => {
        this.salvando.set(false);
        this.aplicarErrosServidor(err);
      },
    });
  }

  voltar(): void {
    this.location.back();
  }

  private aplicarErrosServidor(err: unknown): void {
    const corpo = (err as { error?: { field?: string; detail?: string; errors?: { field?: string; message?: string }[] } })?.error;
    if (corpo?.errors?.length) {
      for (const issue of corpo.errors) {
        if (issue.field && this.form.get(issue.field)) {
          this.form.get(issue.field)?.setErrors({ serverError: issue.message ?? 'Valor inválido' });
        }
      }
    } else if (corpo?.field && this.form.get(corpo.field)) {
      this.form.get(corpo.field)?.setErrors({ serverError: corpo.detail ?? 'Valor inválido' });
    }
    this.erroApi.set(extrairMensagemErroApi(err, 'Não foi possível salvar o cupom.'));
  }

  private formatarParaDatetimeLocal(iso: string): string {
    if (!iso) {
      return '';
    }
    return iso.slice(0, 16);
  }

  private normalizarDataIso(valor: string): string {
    return valor.length === 16 ? `${valor}:00` : valor;
  }
}
