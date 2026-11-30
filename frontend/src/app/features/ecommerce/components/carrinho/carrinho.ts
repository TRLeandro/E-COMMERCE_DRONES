import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin, switchMap, take, takeWhile, timer } from 'rxjs';
import {
  CheckoutResponse,
  MetodoPagamentoCheckout,
  PagamentoResumo,
  StatusPagamento,
} from '../../../../core/models/checkout/Checkout';
import { DroneImagem } from '../../../../core/models/drone/Drone';
import { Endereco } from '../../../../core/models/endereco/Endereco';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { CheckoutApiService } from '../../../../core/services/CheckoutApiService';
import { DroneService } from '../../../../core/services/DroneService';
import { EnderecoApiService } from '../../../../core/services/EnderecoApiService';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { PerfilService } from '../../../../core/services/PerfilService';
import { DroneMarkComponent } from '../../../../shared/components/drone-mark/drone-mark';
import { TituloPagina } from '../../../../shared/components/titulo-pagina/titulo-pagina';
import { formatarPreco } from '../../../../shared/utils/drone-formatters';
import { extrairMensagemErroApi, urlExternaSegura } from '../../../../shared/utils/pedido-helpers';

type EtapaCheckout = 'carrinho' | 'endereco' | 'pagamento' | 'concluido';

@Component({
  imports: [DatePipe, DroneMarkComponent, MatIconModule, RouterLink, TituloPagina],
  selector: 'app-carrinho',
  standalone: true,
  templateUrl: './carrinho.html',
})
export class Carrinho implements OnInit {
  readonly carrinho = inject(CarrinhoService);
  readonly etapa = signal<EtapaCheckout>('carrinho');
  readonly enderecos = signal<Endereco[]>([]);
  readonly enderecoSelecionado = signal<number | null>(null);
  readonly metodoPagamento = signal<MetodoPagamentoCheckout>('PIX');
  readonly pedidoFinalizado = signal<CheckoutResponse | null>(null);
  readonly pagamentoAtual = signal<PagamentoResumo | null>(null);
  readonly consultandoCobranca = signal(false);
  readonly verificandoPagamento = signal(false);
  readonly pixCopiado = signal(false);
  readonly carregando = signal(false);
  readonly erro = signal('');

  private readonly droneService = inject(DroneService);
  private readonly auth = inject(AuthService);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly pedidoApi = inject(PedidoApiService);
  private readonly enderecoApi = inject(EnderecoApiService);
  private readonly perfilService = inject(PerfilService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private pollingSub?: Subscription;

  readonly formatarPreco = formatarPreco;
  readonly urlExternaSegura = urlExternaSegura;

  constructor() {
    this.destroyRef.onDestroy(() => this.pararPolling());
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(take(1)).subscribe((params) => {
      if (params.get('checkout') === 'true' && this.carrinho.itens().length > 0) {
        this.iniciarCheckout();
      }
    });
  }

  obterUrlImagem(imagem: DroneImagem): string {
    return this.droneService.obterUrlImagem(imagem);
  }

  alterarQuantidade(droneId: number, quantidade: number): void {
    this.carrinho.definirQuantidade(droneId, quantidade);
  }

  remover(droneId: number): void {
    this.carrinho.remover(droneId);
  }

  iniciarCheckout(): void {
    if (this.carregando()) {
      return;
    }
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: '/carrinho?checkout=true' },
      });
      return;
    }
    if (this.carrinho.itens().length === 0) {
      this.erro.set('Adicione ao menos um drone ao carrinho para continuar.');
      return;
    }

    this.erro.set('');
    this.carregando.set(true);
    forkJoin({
      perfil: this.perfilService.obterPerfil(),
      enderecos: this.enderecoApi.listar(0, 100),
    }).subscribe({
      next: ({ perfil, enderecos }) => {
        if (!perfil.nomeCompleto?.trim() || !perfil.cpf?.trim()) {
          this.erro.set('Complete seu nome e CPF em Minha conta antes de finalizar o pedido.');
          this.carregando.set(false);
          return;
        }
        this.enderecos.set(enderecos.items);
        const principal = enderecos.items.find((endereco) => endereco.principal);
        this.enderecoSelecionado.set(principal?.id ?? enderecos.items[0]?.id ?? null);
        this.etapa.set('endereco');
        this.carregando.set(false);
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível carregar seus dados de entrega.'));
        this.carregando.set(false);
      },
    });
  }

  continuarParaPagamento(): void {
    if (this.enderecoSelecionado() === null) {
      this.erro.set('Selecione um endereço de entrega para continuar.');
      return;
    }
    this.erro.set('');
    this.etapa.set('pagamento');
  }

  selecionarEndereco(enderecoId: number): void {
    this.enderecoSelecionado.set(enderecoId);
    this.erro.set('');
  }

  selecionarMetodo(metodo: MetodoPagamentoCheckout): void {
    this.metodoPagamento.set(metodo);
  }

  criarPedido(): void {
    const enderecoId = this.enderecoSelecionado();
    if (enderecoId === null || this.carregando()) {
      return;
    }

    this.erro.set('');
    this.pixCopiado.set(false);
    this.carregando.set(true);
    this.checkoutApi.finalizar({
      enderecoId,
      itens: this.carrinho.itens().map(({ droneId, quantidade }) => ({ droneId, quantidade })),
      metodoPagamento: this.metodoPagamento(),
    }).subscribe({
      next: (resposta) => {
        this.carrinho.limpar();
        this.pedidoFinalizado.set(resposta);
        this.pagamentoAtual.set({
          id: resposta.pagamentoId,
          metodo: resposta.metodoPagamento,
          valor: resposta.pedido.valorTotal,
          statusPagamento: (resposta.statusPagamento as StatusPagamento) ?? 'PROCESSANDO',
          invoiceUrl: resposta.invoiceUrl ?? null,
          pixQrCodeBase64: resposta.pixQrCodeBase64 ?? null,
          pixCopiaECola: resposta.pixCopiaECola ?? resposta.codigoPixDemonstracao ?? null,
          pixExpiracao: null,
          motivoRecusa: null,
          criadoEm: null,
          pagoEm: null,
        });
        this.carregando.set(false);

        if (resposta.statusPagamento === 'PROCESSANDO') {
          this.iniciarPollingPagamento(resposta.pedido.id);
        } else if (resposta.statusPagamento === 'APROVADO') {
          this.etapa.set('concluido');
        }
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível criar o pedido. Confira o estoque e tente novamente.'));
        this.carregando.set(false);
      },
    });
  }

  verificarStatusPagamento(): void {
    const pedido = this.pedidoFinalizado();
    if (!pedido || this.verificandoPagamento()) {
      return;
    }

    this.erro.set('');
    this.verificandoPagamento.set(true);
    this.pedidoApi.sincronizarPagamento(pedido.pedido.id).subscribe({
      next: (atualizado) => {
        if (atualizado.ultimoPagamento) {
          this.pagamentoAtual.set(atualizado.ultimoPagamento);
        }
        this.verificandoPagamento.set(false);
        if (atualizado.statusPedido === 'PAGO') {
          this.pararPolling();
          this.etapa.set('concluido');
        }
      },
      error: (error: unknown) => {
        this.erro.set(extrairMensagemErroApi(error, 'Não foi possível consultar o status do pagamento agora.'));
        this.verificandoPagamento.set(false);
      },
    });
  }

  async copiarCodigoPix(): Promise<void> {
    const codigo = this.pagamentoAtual()?.pixCopiaECola;
    if (!codigo) {
      return;
    }
    try {
      await navigator.clipboard?.writeText(codigo);
      this.pixCopiado.set(true);
    } catch {
      this.pixCopiado.set(false);
    }
  }

  voltarParaEndereco(): void {
    this.pararPolling();
    this.pedidoFinalizado.set(null);
    this.pagamentoAtual.set(null);
    this.pixCopiado.set(false);
    this.erro.set('');
    this.etapa.set('endereco');
  }

  private iniciarPollingPagamento(pedidoId: number): void {
    this.pararPolling();
    this.consultandoCobranca.set(true);

    this.pollingSub = timer(0, 2000)
      .pipe(
        switchMap(() => this.pedidoApi.obterPagamentoAtual(pedidoId)),
        takeWhile((pag) => pag.statusPagamento === 'PROCESSANDO', true),
        take(15),
      )
      .subscribe({
        next: (pag) => {
          this.pagamentoAtual.set(pag);
          if (pag.statusPagamento !== 'PROCESSANDO') {
            this.consultandoCobranca.set(false);
          }
          if (pag.statusPagamento === 'APROVADO') {
            this.etapa.set('concluido');
          }
        },
        error: (error: unknown) => {
          this.consultandoCobranca.set(false);
          this.erro.set(
            extrairMensagemErroApi(
              error,
              'A cobrança segue em geração. Você pode acompanhar pelo menu Meus pedidos.',
            ),
          );
        },
        complete: () => {
          this.consultandoCobranca.set(false);
        },
      });
  }

  private pararPolling(): void {
    this.pollingSub?.unsubscribe();
    this.pollingSub = undefined;
    this.consultandoCobranca.set(false);
  }
}
