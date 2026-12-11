import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth/AuthService';
import { AuthShell } from '../auth-shell/auth-shell';
import { backendFormValidators } from '../../../shared/utils/backend-form-validation';

type CampoReset = 'email' | 'token' | 'novaSenha';

const DURACAO_CODIGO_SEGUNDOS = 5 * 60;

function validarSenhasIguais(group: AbstractControl): ValidationErrors | null {
  const novaSenha = group.get('novaSenha')?.value;
  const confirmarSenha = group.get('confirmarSenha')?.value;
  if (!novaSenha || !confirmarSenha) {
    return null;
  }
  return novaSenha === confirmarSenha ? null : { senhasDiferentes: true };
}

@Component({
  imports: [MatIconModule, ReactiveFormsModule, RouterLink, AuthShell],
  selector: 'app-resetar-senha',
  templateUrl: './resetar-senha.html',
})
export class ResetarSenha {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private timerId: ReturnType<typeof setInterval> | null = null;

  readonly enviando = signal(false);
  readonly reenviando = signal(false);
  readonly mostrarNovaSenha = signal(false);
  readonly mostrarConfirmarSenha = signal(false);
  readonly erro = signal<string | null>(null);
  readonly avisoEnvio = signal<string | null>(null);
  readonly segundosRestantes = signal<number | null>(null);

  readonly tempoFormatado = computed(() => {
    const segundos = this.segundosRestantes();
    if (segundos === null) return null;
    const min = Math.floor(segundos / 60);
    const seg = segundos % 60;
    return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
  });

  readonly codigoExpiradoVisual = computed(() => {
    const segundos = this.segundosRestantes();
    return segundos !== null && segundos <= 0;
  });

  form = this.fb.group(
    {
      email: ['', [Validators.required, backendFormValidators.email]],
      token: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      novaSenha: ['', [Validators.required, Validators.minLength(6)]],
      confirmarSenha: ['', [Validators.required]],
    },
    { validators: validarSenhasIguais },
  );

  constructor() {
    const queryParams = this.route.snapshot.queryParamMap;
    const emailInicial = queryParams.get('email')?.trim() ?? '';
    if (emailInicial) {
      this.form.controls.email.setValue(emailInicial);
    }
    if (queryParams.get('enviado') === '1') {
      this.avisoEnvio.set(
        emailInicial
          ? `Enviamos um código de 6 dígitos para ${emailInicial}.`
          : 'Enviamos um código de 6 dígitos para o seu e-mail.',
      );
      this.iniciarContagemRegressiva();
    }

    this.destroyRef.onDestroy(() => this.pararContagemRegressiva());
  }

  aoDigitarCodigo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const apenasDigitos = input.value.replace(/\D+/g, '').slice(0, 6);
    if (apenasDigitos !== input.value) {
      input.value = apenasDigitos;
    }
    this.form.controls.token.setValue(apenasDigitos, { emitEvent: false });
  }

  redefinir(): void {
    const emailNormalizado = (this.form.controls.email.value ?? '').trim();
    if (emailNormalizado !== this.form.controls.email.value) {
      this.form.controls.email.setValue(emailNormalizado);
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.enviando()) return;

    const { email, token, novaSenha } = this.form.getRawValue();
    this.enviando.set(true);
    this.erro.set(null);

    this.authService
      .redefinirSenha({
        email: (email ?? '').trim(),
        token: (token ?? '').trim(),
        novaSenha: novaSenha ?? '',
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.pararContagemRegressiva();
          void this.router.navigate(['/login'], {
            queryParams: { senhaRedefinida: '1' },
          });
        },
        error: (err: unknown) => {
          this.enviando.set(false);
          this.erro.set(this.aplicarErros(err));
        },
      });
  }

  reenviarCodigo(): void {
    const controleEmail = this.form.controls.email;
    if (controleEmail.invalid) {
      controleEmail.markAsTouched();
      this.erro.set('Informe um e-mail válido para reenviar o código.');
      return;
    }
    if (this.reenviando() || this.enviando()) return;

    const email = (controleEmail.value ?? '').trim();
    this.reenviando.set(true);
    this.erro.set(null);

    this.authService.solicitarRecuperacaoSenha({ email })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: () => {
        this.reenviando.set(false);
        this.form.controls.token.reset('');
        this.avisoEnvio.set(`Enviamos um novo código de 6 dígitos para ${email}.`);
        this.iniciarContagemRegressiva();
      },
      error: (err: unknown) => {
        this.reenviando.set(false);
        this.erro.set(this.aplicarErros(err));
      },
    });
  }

  private iniciarContagemRegressiva(): void {
    this.pararContagemRegressiva();
    this.segundosRestantes.set(DURACAO_CODIGO_SEGUNDOS);
    this.timerId = setInterval(() => {
      const atual = this.segundosRestantes();
      if (atual === null || atual <= 1) {
        this.segundosRestantes.set(0);
        this.pararContagemRegressiva();
        return;
      }
      this.segundosRestantes.set(atual - 1);
    }, 1000);
  }

  private pararContagemRegressiva(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private aplicarErros(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) {
        return 'Não foi possível falar com a loja. Verifique sua conexão e tente de novo.';
      }
      const detalhesLegado: { field?: string; issue?: string }[] = err.error?.error?.details ?? [];
      const detalhesRfc7807: { field?: string; message?: string }[] = err.error?.errors ?? [];
      for (const detalhe of detalhesLegado) {
        this.aplicarErroCampo(detalhe.field, detalhe.issue);
      }
      for (const detalhe of detalhesRfc7807) {
        this.aplicarErroCampo(detalhe.field, detalhe.message);
      }
      const mensagem = err.error?.message ?? err.error?.detail;
      if (typeof mensagem === 'string' && mensagem.trim()) {
        return mensagem;
      }
    }
    return 'Não foi possível redefinir sua senha agora. Tente de novo em instantes.';
  }

  private aplicarErroCampo(field?: string, issue?: string): void {
    const campo = field?.split('.').pop() as CampoReset | undefined;
    const controle = campo ? this.form.controls[campo] : undefined;
    if (controle && issue) {
      controle.setErrors({ serverError: issue });
      controle.markAsTouched();
    }
  }
}
