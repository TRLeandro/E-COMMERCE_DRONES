import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  PedidoDetalhe,
  StatusLogisticoAdmin,
  StatusPedido,
} from '../../../../core/models/checkout/Checkout';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { MoedaBrlPipe } from '../../../../shared/pipes/moeda-brl.pipe';
import {
  classeBadgeStatusPagamento,
  classeBadgeStatusPedido,
  extrairMensagemErroApi,
  rotuloStatusPagamento,
  rotuloStatusPedido,
} from '../../../../shared/utils/pedido-helpers';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';

export type FiltroStatusAdmin = 'TODOS' | StatusPedido;

@Component({
  selector: 'app-pedido-list',
  standalone: true,
  imports: [
    AdminPageHeader,
    DatePipe,
    MatDialogModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MoedaBrlPipe,
  ],
  templateUrl: './pedido-list.html',
})
export class PedidoList implements OnInit {
  private readonly pedidoApi = inject(PedidoApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute, { optional: true });

  readonly pedidos = signal<PedidoDetalhe[]>([]);
  readonly filtroStatus = signal<FiltroStatusAdmin>('TODOS');
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly totalItems = signal(0);
  readonly processandoId = signal<number | null>(null);
  readonly rastreios = signal<Record<number, string>>({});

  readonly pedidosFiltrados = computed(() => this.pedidos());

  readonly rotuloFiltroAtivo = computed(() =>
    this.opcoesFiltro.find((o) => o.valor === this.filtroStatus())?.rotulo ?? 'Todos',
  );

  readonly opcoesFiltro: { valor: FiltroStatusAdmin; rotulo: string }[] = [
    { valor: 'TODOS', rotulo: 'Todos' },
    { valor: 'PENDENTE', rotulo: 'Pendentes' },
    { valor: 'PAGO', rotulo: 'Pagos' },
    { valor: 'EM_SEPARACAO', rotulo: 'Em separação' },
    { valor: 'ENVIADO', rotulo: 'Enviados' },
    { valor: 'ENTREGUE', rotulo: 'Entregues' },
    { valor: 'CANCELADO', rotulo: 'Cancelados' },
  ];

  readonly rotuloStatusPedido = rotuloStatusPedido;
  readonly rotuloStatusPagamento = rotuloStatusPagamento;
  readonly classeBadgeStatusPedido = classeBadgeStatusPedido;
  readonly classeBadgeStatusPagamento = classeBadgeStatusPagamento;

  ngOnInit(): void {
    const statusUrl = this.route?.snapshot.queryParamMap.get('status')?.toUpperCase() as
      | FiltroStatusAdmin
      | undefined;
    if (statusUrl && this.opcoesFiltro.some((opcao) => opcao.valor === statusUrl)) {
      this.filtroStatus.set(statusUrl);
    }
    this.carregarPedidos();
  }

  carregarPedidos(page = this.pageIndex(), size = this.pageSize()): void {
    this.carregando.set(true);
    this.erro.set('');
    const filtro = this.filtroStatus();
    const status = filtro === 'TODOS' ? null : filtro;

    this.pedidoApi
      .listarTodosAdmin(page, size, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.pedidos.set(resposta.items);
          this.pageIndex.set(resposta.page);
          this.pageSize.set(resposta.pageSize);
          this.totalItems.set(resposta.totalItems);
          this.carregando.set(false);
        },
        error: (error: unknown) => {
          this.erro.set(extrairMensagemErroApi(error, 'Não foi possível carregar os pedidos.'));
          this.carregando.set(false);
        },
      });
  }

  definirFiltro(filtro: FiltroStatusAdmin): void {
    if (this.filtroStatus() === filtro) {
      return;
    }
    this.filtroStatus.set(filtro);
    this.carregarPedidos(0, this.pageSize());
  }

  definirRastreio(pedidoId: number, codigo: string): void {
    this.rastreios.update((mapa) => ({ ...mapa, [pedidoId]: codigo }));
  }

  avancarStatus(pedido: PedidoDetalhe, novoStatus: StatusLogisticoAdmin): void {
    if (this.processandoId() !== null) {
      return;
    }

    const codigoRastreio = novoStatus === 'ENVIADO' ? (this.rastreios()[pedido.id] ?? '') : null;
    this.erro.set('');
    this.processandoId.set(pedido.id);

    this.pedidoApi
      .atualizarStatusAdmin(pedido.id, novoStatus, codigoRastreio)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (atualizado) => {
        this.substituirPedido(atualizado);
        this.processandoId.set(null);
        this.snackBar.open(
          `Pedido #${pedido.id} atualizado para ${rotuloStatusPedido(atualizado.statusPedido)}.`,
          'Fechar',
          { duration: 3500 },
        );
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível atualizar o status do pedido.'));
        this.processandoId.set(null);
      },
    });
  }

  sincronizar(pedido: PedidoDetalhe): void {
    if (this.processandoId() !== null) {
      return;
    }

    this.erro.set('');
    this.processandoId.set(pedido.id);
    this.pedidoApi
      .sincronizarPagamento(pedido.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (atualizado) => {
        this.substituirPedido(atualizado);
        this.processandoId.set(null);
        this.snackBar.open(
          `Pedido #${pedido.id} sincronizado: ${rotuloStatusPedido(atualizado.statusPedido)}.`,
          'Fechar',
          { duration: 3500 },
        );
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível sincronizar o pedido com o Asaas.'));
        this.processandoId.set(null);
      },
    });
  }

  cancelar(pedido: PedidoDetalhe): void {
    if (this.processandoId() !== null || !this.podeCancelar(pedido)) {
      return;
    }

    const jaPago = pedido.statusPedido === 'PAGO' || pedido.statusPedido === 'EM_SEPARACAO';
    const mensagem = jaPago
      ? `Deseja cancelar o pedido #${pedido.id}? O estorno financeiro real será solicitado no Asaas e o estoque será devolvido.`
      : `Deseja cancelar o pedido #${pedido.id}? A cobrança aberta será cancelada no Asaas e o estoque devolvido.`;

    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          titulo: `Cancelar pedido #${pedido.id}`,
          mensagem,
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado: boolean) => {
        if (!confirmado) {
          return;
        }
        this.erro.set('');
        this.processandoId.set(pedido.id);
        this.pedidoApi
          .cancelarPedido(pedido.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
          next: (cancelado) => {
            this.substituirPedido(cancelado);
            this.processandoId.set(null);
            this.snackBar.open(`Pedido #${pedido.id} cancelado.`, 'Fechar', { duration: 3500 });
          },
          error: (error: unknown) => {
            this.erro.set(extrairMensagemErroApi(error, 'Não foi possível cancelar o pedido.'));
            this.processandoId.set(null);
          },
        });
      });
  }

  aoMudarPagina(event: PageEvent): void {
    this.carregarPedidos(event.pageIndex, event.pageSize);
  }

  podeCancelar(pedido: PedidoDetalhe): boolean {
    return pedido.statusPedido === 'PENDENTE'
      || pedido.statusPedido === 'PAGO'
      || pedido.statusPedido === 'EM_SEPARACAO';
  }

  private substituirPedido(atualizado: PedidoDetalhe): void {
    this.pedidos.update((lista) =>
      lista.map((item) => (item.id === atualizado.id ? atualizado : item)),
    );
  }
}
