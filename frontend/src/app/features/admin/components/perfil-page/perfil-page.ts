import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PerfilService } from '../../../../core/services/PerfilService';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { backendFormValidators } from '../../../../shared/utils/backend-form-validation';

@Component({
  selector: 'app-perfil-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    RouterLink,
  ],
  templateUrl: './perfil-page.html',
  styleUrl: './perfil-page.css',
})
export class PerfilPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly perfilService = inject(PerfilService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  carregando = false;
  erroCarregamento = '';

  perfilForm = this.fb.group({
    login: [{ value: '', disabled: true }],
    nomeCompleto: ['', [Validators.required, backendFormValidators.nomeCompleto]],
    email: [{ value: '', disabled: true }],
    cpf: ['', [Validators.required, backendFormValidators.cpf]],
    telefone: ['', [Validators.required, backendFormValidators.telefone]]
  });


  ngOnInit(): void {
    this.carregarPerfil();
  }

  formatarCpf(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitos = input.value.replace(/\D/g, '').slice(0, 11);
    let valor = digitos;

    if (digitos.length > 9) {
      valor = `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
    } else if (digitos.length > 6) {
      valor = `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
    } else if (digitos.length > 3) {
      valor = `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
    }

    this.perfilForm.controls.cpf.setValue(valor);
  }

  formatarTelefone(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitos = input.value.replace(/\D/g, '').slice(0, 11);
    let valor = digitos;

    if (digitos.length > 10) {
      valor = `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
    } else if (digitos.length > 6) {
      valor = `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    } else if (digitos.length > 2) {
      valor = `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    } else if (digitos.length > 0) {
      valor = `(${digitos}`;
    }

    this.perfilForm.controls.telefone.setValue(valor);
  }

  carregarPerfil(): void {
    this.carregando = true;
    this.erroCarregamento = '';
    this.cdr.markForCheck();

    this.perfilService
      .obterPerfil()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (perfil) => {
        this.perfilForm.patchValue({
          login: perfil.login,
          nomeCompleto: perfil.nomeCompleto,
          email: perfil.email,
          cpf: perfil.cpf,
          telefone: perfil.telefone
        });

        this.carregando = false;
        this.cdr.markForCheck();
      },
      error: (erro) => {
        console.error('Erro ao carregar perfil:', erro);

        this.erroCarregamento =
          'Não foi possível carregar seus dados.';

        this.carregando = false;
        this.cdr.markForCheck();
      }
    });
  }

  salvando = false;
  mensagemSucesso = '';
  erroSalvamento = '';

salvarPerfil(): void {
  if (this.perfilForm.invalid || this.salvando) {
    this.perfilForm.markAllAsTouched();
    this.cdr.markForCheck();
    return;
  }

  const dados = {
    nomeCompleto:
      this.perfilForm.controls.nomeCompleto.value ?? '',

    cpf:
      this.perfilForm.controls.cpf.value ?? '',

    telefone:
      this.perfilForm.controls.telefone.value ?? ''
  };

  this.salvando = true;
  this.mensagemSucesso = '';
  this.erroSalvamento = '';
  this.cdr.markForCheck();

  this.perfilService
    .atualizarPerfil(dados)
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
    next: (perfilAtualizado) => {
      this.perfilForm.patchValue({
        login: perfilAtualizado.login,
        nomeCompleto: perfilAtualizado.nomeCompleto,
        email: perfilAtualizado.email,
        cpf: perfilAtualizado.cpf,
        telefone: perfilAtualizado.telefone
      });

      this.mensagemSucesso = 'Dados atualizados com sucesso!';
      this.salvando = false;
      this.cdr.markForCheck();
    },

    error: (erro) => {
      console.error('Erro ao atualizar perfil:', erro);

      this.erroSalvamento =
        erro.error?.detail ??
        erro.error?.errors?.[0]?.message ??
        erro.error?.message ??
        'Não foi possível salvar as alterações.';

      this.salvando = false;
      this.cdr.markForCheck();
    }
  });
}
}
