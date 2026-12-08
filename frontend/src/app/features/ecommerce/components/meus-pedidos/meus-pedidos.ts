import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  MetodoPagamentoCheckout,
  PagamentoResumo,
  PedidoDetalhe,
} from '../../../../core/models/checkout/Checkout';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { formatarPreco } from '../../../../shared/utils/drone-formatters';
import {
  classeBadgeStatusPagamento,
  classeBadgeStatusPedido,
  extrairMensagemErroApi,
  rotuloStatusPagamento,
  rotuloStatusPedido,
  urlExternaSegura,
} from '../../../../shared/utils/pedido-helpers';

@Component({
  selector: 'app-meus-pedidos',
  standalone: true,
  imports: [DatePipe, MatDialogModule, MatIconModule, MatSnackBarModule, RouterLink],
  templateUrl: './meus-pedidos.html',
  host: { class: 'block min-w-0' },
})
export class MeusPedidos implements OnInit {
  private readonly pedidoApi = inject(PedidoApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly pedidos = signal<PedidoDetalhe[]>([]);
  readonly carregando = signal(true);
  readonly erro = signal('');
  readonly page = signal(0);
  readonly pageSize = signal(10);
  readonly totalItems = signal(0);
  readonly totalPages = signal(0);
  readonly acaoEmAndamentoId = signal<number | null>(null);
  readonly pixCopiadoPedidoId = signal<number | null>(null);
  readonly pixStatusCopia = signal<{ pedidoId: number; tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  readonly pedidoDestaqueId = signal<number | null>(null);

  private copiaTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly formatarPreco = formatarPreco;
  readonly urlExternaSegura = urlExternaSegura;
  readonly rotuloStatusPedido = rotuloStatusPedido;
  readonly rotuloStatusPagamento = rotuloStatusPagamento;
  readonly classeBadgeStatusPedido = classeBadgeStatusPedido;
  readonly classeBadgeStatusPagamento = classeBadgeStatusPagamento;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copiaTimerId !== null) {
        clearTimeout(this.copiaTimerId);
        this.copiaTimerId = null;
      }
    });
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const raw = params.get('id');
        const id = raw ? Number(raw) : NaN;
        this.pedidoDestaqueId.set(Number.isFinite(id) && id > 0 ? id : null);
      });

    this.carregar(0);
  }

  carregar(pagina = this.page()): void {
    this.carregando.set(true);
    this.erro.set('');

    this.pedidoApi
      .listarMeusPedidos(pagina, this.pageSize())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.pedidos.set(resposta.items);
          this.page.set(resposta.page);
          this.pageSize.set(resposta.pageSize);
          this.totalItems.set(resposta.totalItems);
          this.totalPages.set(resposta.totalPages);
          this.carregando.set(false);
        },
        error: (error: unknown) => {
          this.erro.set(extrairMensagemErroApi(error, 'Não foi possível carregar seus pedidos.'));
          this.carregando.set(false);
        },
      });
  }

  atualizarCobranca(pedido: PedidoDetalhe): void {
    if (this.acaoEmAndamentoId() !== null) {
      return;
    }

    this.erro.set('');
    this.acaoEmAndamentoId.set(pedido.id);
    this.pedidoApi.obterPagamentoAtual(pedido.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (pagamento) => {
        this.atualizarPagamentoNoPedido(pedido.id, pagamento);
        this.acaoEmAndamentoId.set(null);
        if (pagamento.statusPagamento === 'APROVADO') {
          this.carregar(this.page());
        }
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível atualizar a cobrança.'));
        this.acaoEmAndamentoId.set(null);
      },
    });
  }

  sincronizar(pedido: PedidoDetalhe): void {
    if (this.acaoEmAndamentoId() !== null) {
      return;
    }

    this.erro.set('');
    this.acaoEmAndamentoId.set(pedido.id);
    this.pedidoApi.sincronizarPagamento(pedido.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (atualizado) => {
        this.substituirPedido(atualizado);
        this.acaoEmAndamentoId.set(null);
        this.snackBar.open(`Status do pedido #${pedido.id}: ${rotuloStatusPedido(atualizado.statusPedido)}.`, 'Fechar', {
          duration: 3500,
        });
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível verificar o pagamento no Asaas.'));
        this.acaoEmAndamentoId.set(null);
      },
    });
  }

  retentar(pedido: PedidoDetalhe, metodo: MetodoPagamentoCheckout): void {
    if (this.acaoEmAndamentoId() !== null) {
      return;
    }

    this.erro.set('');
    this.acaoEmAndamentoId.set(pedido.id);
    this.pedidoApi.retentarPagamento(pedido.id, metodo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (novoPagamento) => {
        this.atualizarPagamentoNoPedido(pedido.id, novoPagamento);
        this.acaoEmAndamentoId.set(null);
        this.snackBar.open(
          `Nova tentativa via ${metodo === 'PIX' ? 'PIX' : 'Cartão'} iniciada. Atualize em instantes para ver os dados.`,
          'Fechar',
          { duration: 4000 },
        );
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível iniciar nova tentativa de pagamento.'));
        this.acaoEmAndamentoId.set(null);
      },
    });
  }

  cancelar(pedido: PedidoDetalhe): void {
    if (this.acaoEmAndamentoId() !== null || !this.podeCancelar(pedido)) {
      return;
    }

    const jaPago = pedido.statusPedido === 'PAGO' || pedido.statusPedido === 'EM_SEPARACAO';
    const mensagem = jaPago
      ? `Deseja cancelar o pedido #${pedido.id}? O estorno financeiro será solicitado no Asaas e as unidades voltarão ao estoque.`
      : `Deseja cancelar o pedido #${pedido.id}? A cobrança aberta será encerrada e os itens voltarão ao estoque.`;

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
        this.acaoEmAndamentoId.set(pedido.id);
        this.pedidoApi.cancelarPedido(pedido.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
          next: (cancelado) => {
            this.substituirPedido(cancelado);
            this.acaoEmAndamentoId.set(null);
            this.snackBar.open(`Pedido #${pedido.id} cancelado com sucesso.`, 'Fechar', { duration: 3500 });
          },
          error: (error: unknown) => {
            this.erro.set(extrairMensagemErroApi(error, 'Não foi possível cancelar o pedido.'));
            this.acaoEmAndamentoId.set(null);
          },
        });
      });
  }

  async copiarPix(pedidoId: number, codigo: string): Promise<void> {
    if (this.copiaTimerId !== null) {
      clearTimeout(this.copiaTimerId);
      this.copiaTimerId = null;
    }

    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard?.writeText) {
      this.pixCopiadoPedidoId.set(null);
      this.pixStatusCopia.set({
        pedidoId,
        tipo: 'erro',
        texto: 'Não foi possível copiar automaticamente. Copie o código PIX manualmente.',
      });
      return;
    }

    try {
      await clipboard.writeText(codigo);
      this.pixCopiadoPedidoId.set(pedidoId);
      this.pixStatusCopia.set({
        pedidoId,
        tipo: 'sucesso',
        texto: 'Código PIX copiado para a área de transferência.',
      });
      this.copiaTimerId = setTimeout(() => {
        if (this.pixCopiadoPedidoId() === pedidoId) {
          this.pixCopiadoPedidoId.set(null);
        }
        this.copiaTimerId = null;
      }, 3000);
    } catch {
      this.pixCopiadoPedidoId.set(null);
      this.pixStatusCopia.set({
        pedidoId,
        tipo: 'erro',
        texto: 'Falha ao acessar a área de transferência. Copie o código PIX manualmente.',
      });
    }
  }

  podeCancelar(pedido: PedidoDetalhe): boolean {
    return pedido.statusPedido === 'PENDENTE'
      || pedido.statusPedido === 'PAGO'
      || pedido.statusPedido === 'EM_SEPARACAO';
  }

  podeRetentar(pedido: PedidoDetalhe): boolean {
    return pedido.statusPedido === 'PENDENTE'
      && pedido.ultimoPagamento?.statusPagamento !== 'PROCESSANDO';
  }

  private substituirPedido(atualizado: PedidoDetalhe): void {
    this.pedidos.update((lista) =>
      lista.map((item) => (item.id === atualizado.id ? atualizado : item)),
    );
  }

  private atualizarPagamentoNoPedido(pedidoId: number, pagamento: PagamentoResumo): void {
    this.pedidos.update((lista) =>
      lista.map((item) =>
        item.id === pedidoId
          ? {
              ...item,
              ultimoPagamento: pagamento,
              pagamentos: [pagamento, ...item.pagamentos.filter((p) => p.id !== pagamento.id)],
            }
          : item,
      ),
    );
  }
}
