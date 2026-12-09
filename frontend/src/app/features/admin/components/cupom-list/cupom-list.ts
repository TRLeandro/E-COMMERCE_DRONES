import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { CupomResponse } from '../../../../core/models/cupom/Cupom';
import { CupomService } from '../../../../core/services/CupomService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { MoedaBrlPipe } from '../../../../shared/pipes/moeda-brl.pipe';
import { extrairMensagemErroApi } from '../../../../shared/utils/pedido-helpers';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';

@Component({
  selector: 'app-cupom-list',
  standalone: true,
  imports: [
    AdminPageHeader,
    DatePipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatTableModule,
    MatTooltipModule,
    MoedaBrlPipe,
    RouterLink,
  ],
  templateUrl: './cupom-list.html',
})
export class CupomList implements OnInit {
  private readonly cupomService = inject(CupomService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly displayedColumns: string[] = ['codigo', 'beneficio', 'vigencia', 'usos', 'situacao', 'acao'];
  readonly cupons = signal<CupomResponse[]>([]);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly totalItems = signal(0);
  readonly filtroTermo = signal('');
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly processandoId = signal<number | null>(null);

  ngOnInit(): void {
    this.carregarCupons();
  }

  carregarCupons(): void {
    this.carregando.set(true);
    this.erro.set('');
    this.cupomService
      .findAll(this.pageIndex(), this.pageSize(), this.filtroTermo())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.cupons.set(resposta.items);
          this.pageIndex.set(resposta.page);
          this.pageSize.set(resposta.pageSize);
          this.totalItems.set(resposta.totalItems);
          this.carregando.set(false);
        },
        error: (err: unknown) => {
          this.erro.set(extrairMensagemErroApi(err, 'Não foi possível carregar os cupons.'));
          this.carregando.set(false);
        },
      });
  }

  filtrar(termo: string): void {
    this.filtroTermo.set(termo.trim());
    this.pageIndex.set(0);
    this.carregarCupons();
  }

  limparFiltro(input: HTMLInputElement): void {
    input.value = '';
    this.filtroTermo.set('');
    this.pageIndex.set(0);
    this.carregarCupons();
  }

  mudarPagina(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.carregarCupons();
  }

  alternarAtivo(cupom: CupomResponse): void {
    if (this.processandoId() !== null) {
      return;
    }
    this.processandoId.set(cupom.id);
    const proximoStatus = !cupom.ativo;
    this.cupomService
      .alternarAtivo(cupom.id, proximoStatus)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.processandoId.set(null);
          this.snackBar.open(
            proximoStatus ? `Cupom ${cupom.codigo} ativado.` : `Cupom ${cupom.codigo} desativado.`,
            'Fechar',
            { duration: 3000 },
          );
          this.carregarCupons();
        },
        error: (err: unknown) => {
          this.processandoId.set(null);
          this.snackBar.open(extrairMensagemErroApi(err, 'Não foi possível atualizar o status do cupom.'), 'Fechar', {
            duration: 4000,
          });
        },
      });
  }

  excluirCupom(cupom: CupomResponse): void {
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        titulo: 'Excluir cupom',
        mensagem: `Deseja excluir permanentemente o cupom "${cupom.codigo}"? Cupons já utilizados em pedidos devem ser apenas desativados.`,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado: boolean) => {
        if (!confirmado) {
          return;
        }
        this.processandoId.set(cupom.id);
        this.cupomService
          .delete(cupom.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.processandoId.set(null);
              this.snackBar.open(`Cupom ${cupom.codigo} excluído.`, 'Fechar', { duration: 3000 });
              this.carregarCupons();
            },
            error: (err: unknown) => {
              this.processandoId.set(null);
              this.snackBar.open(extrairMensagemErroApi(err, 'Não foi possível excluir este cupom.'), 'Fechar', {
                duration: 4500,
              });
            },
          });
      });
  }
}
