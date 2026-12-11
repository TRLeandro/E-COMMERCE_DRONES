import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { Administrador } from '../../../../core/models/administrador/Administrado';
import { AdministradorService } from '../../../../core/services/AdministradorService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { backendFormValidators } from '../../../../shared/utils/backend-form-validation';

@Component({
  imports: [
    ReactiveFormsModule,
    AdminPageHeader,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSelectModule,
    MatIconModule,
    MatSnackBarModule,
    MatDialogModule,
],
  selector: 'app-administrador-form',
  styleUrl: './administrador-form.css',
  templateUrl: './administrador-form.html',
})
export class AdministradorForm implements OnInit {
  readonly form: FormGroup;
  private readonly location = inject(Location);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  salvando = false;

  constructor(
    private fb: FormBuilder,
    private administradorService: AdministradorService,
    private activatedRoute: ActivatedRoute,
    private snack: MatSnackBar,
    private router: Router,
    private dialog: MatDialog
  ) {
    this.form = this.fb.group({
      id: [null],
      login: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50)]],
      senha: ['', [Validators.required, Validators.minLength(6)]],
      email: ['', [Validators.required, backendFormValidators.email]],
      perfil: ['ADMIN']
    });
  }

  ngOnInit(): void {
    const administrador = this.activatedRoute.snapshot.data['administrador'] as Administrador | undefined;

    if (administrador) {
      this.form.patchValue(administrador);
    }
  }

  salvar(): void {
    if (this.salvando) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.markForCheck();
      this.exibirMensagem('Preencha todos os campos obrigatórios.');
      return;
    }

    this.salvando = true;
    this.cdr.markForCheck();

    const administrador = this.form.value as Administrador;
    const resultado = administrador.id
      ? this.administradorService.update(administrador.id, administrador)
      : this.administradorService.create(administrador);

    resultado.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando = false;
        this.cdr.markForCheck();
        this.exibirMensagem('Administrador salvo com sucesso!');
        this.router.navigate(['/admin/administradores']);
      },
      error: (error) => {
        this.salvando = false;
        this.cdr.markForCheck();
        this.exibirMensagem('Erro ao salvar o administrador.');
        console.error('Erro ao salvar administrador:', error);
      }
    });
  }

  excluir(): void {
    const administrador = this.form.value as Administrador;

    if (!administrador.id) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        titulo: 'Excluir Administrador',
        mensagem: `Deseja realmente excluir o administrador "${administrador.login}"?`
      }
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado) => {
        if (!confirmado) {
          return;
        }

        this.administradorService
          .delete(administrador.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.exibirMensagem('Administrador excluído com sucesso!');
              this.router.navigate(['/admin/administradores']);
            },
            error: (error) => {
              this.exibirMensagem('Erro ao excluir o administrador.');
              console.error('Erro ao excluir administrador:', error);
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
}
