import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth/AuthService';
import { AuthShell } from '../auth-shell/auth-shell';
import { backendFormValidators } from '../../../shared/utils/backend-form-validation';

@Component({
  imports: [ReactiveFormsModule, RouterLink, AuthShell],
  selector: 'app-esqueci-senha',
  templateUrl: './esqueci-senha.html',
})
export class EsqueciSenha {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly enviando = signal(false);
  readonly erro = signal<string | null>(null);

  form = this.fb.group({
    email: ['', [Validators.required, backendFormValidators.email]],
  });

  enviarCodigo(): void {
    const emailNormalizado = (this.form.controls.email.value ?? '').trim();
    if (emailNormalizado !== this.form.controls.email.value) {
      this.form.controls.email.setValue(emailNormalizado);
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.enviando()) return;

    const email = emailNormalizado;
    this.enviando.set(true);
    this.erro.set(null);

    this.authService.solicitarRecuperacaoSenha({ email }).subscribe({
      next: () => {
        this.enviando.set(false);
        void this.router.navigate(['/resetar-senha'], {
          queryParams: { email, enviado: '1' },
        });
      },
      error: (err: unknown) => {
        this.enviando.set(false);
        this.erro.set(this.aplicarErros(err));
      },
    });
  }

  private aplicarErros(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) {
        return 'Não foi possível falar com a loja. Verifique sua conexão e tente de novo.';
      }
      const detalhesLegado: { field?: string; issue?: string }[] = err.error?.error?.details ?? [];
      const detalhesRfc7807: { field?: string; message?: string }[] = err.error?.errors ?? [];
      for (const detalhe of detalhesLegado) {
        if (detalhe.field?.split('.').pop() === 'email' && detalhe.issue) {
          this.form.controls.email.setErrors({ serverError: detalhe.issue });
          this.form.controls.email.markAsTouched();
        }
      }
      for (const detalhe of detalhesRfc7807) {
        if (detalhe.field?.split('.').pop() === 'email' && detalhe.message) {
          this.form.controls.email.setErrors({ serverError: detalhe.message });
          this.form.controls.email.markAsTouched();
        }
      }
      const mensagem = err.error?.message ?? err.error?.detail;
      if (typeof mensagem === 'string' && mensagem.trim()) {
        return mensagem;
      }
    }
    return 'Não foi possível enviar o código agora. Tente de novo em instantes.';
  }
}
