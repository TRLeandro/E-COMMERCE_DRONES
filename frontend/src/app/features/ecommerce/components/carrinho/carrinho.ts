import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin, switchMap, take, takeWhile, timer } from 'rxjs';
import {
  CheckoutRequest,
  CheckoutResponse,
  MetodoPagamentoCheckout,
  PagamentoResumo,
  StatusPagamento,
} from '../../../../core/models/checkout/Checkout';
import { ValidarCupomResponse } from '../../../../core/models/cupom/Cupom';
import { DroneImagem } from '../../../../core/models/drone/Drone';
import { Endereco } from '../../../../core/models/endereco/Endereco';
import { CalculoFreteResponse, ModalidadeFrete, OpcaoFrete } from '../../../../core/models/frete/Frete';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { CheckoutApiService } from '../../../../core/services/CheckoutApiService';
import { CupomService } from '../../../../core/services/CupomService';
import { DroneService } from '../../../../core/services/DroneService';
import { EnderecoApiService } from '../../../../core/services/EnderecoApiService';
import { FreteService } from '../../../../core/services/FreteService';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { PerfilService } from '../../../../core/services/PerfilService';
import { DroneMarkComponent } from '../../../../shared/components/drone-mark/drone-mark';
import { FreteSimuladorComponent } from '../../../../shared/components/frete-simulador/frete-simulador';
import { TituloPagina } from '../../../../shared/components/titulo-pagina/titulo-pagina';
import { formatarPreco } from '../../../../shared/utils/drone-formatters';
import { extrairMensagemErroApi, urlExternaSegura } from '../../../../shared/utils/pedido-helpers';

type EtapaCheckout = 'carrinho' | 'dados' | 'endereco' | 'pagamento' | 'concluido';

interface DadoPessoalPendente {
  campo: 'nomeCompleto' | 'cpf' | 'telefone';
  rotulo: string;
  descricao: string;
}

@Component({
  imports: [DatePipe, DroneMarkComponent, FreteSimuladorComponent, MatIconModule, RouterLink, TituloPagina],
  selector: 'app-carrinho',
  standalone: true,
  templateUrl: './carrinho.html',
})
export class Carrinho implements OnInit {
  readonly carrinho = inject(CarrinhoService);
  readonly etapa = signal<EtapaCheckout>('carrinho');
  readonly etapasCheckout = [
    { id: 'carrinho', rotulo: 'Carrinho' },
    { id: 'dados', rotulo: 'Dados pessoais' },
    { id: 'endereco', rotulo: 'Endereço' },
    { id: 'pagamento', rotulo: 'Pagamento' },
  ] as const;
  readonly dadosPessoaisPendentes = signal<ReadonlyArray<DadoPessoalPendente>>([]);
  readonly enderecos = signal<Endereco[]>([]);
  readonly enderecoSelecionado = signal<number | null>(null);
  readonly metodoPagamento = signal<MetodoPagamentoCheckout>('PIX');
  readonly pedidoFinalizado = signal<CheckoutResponse | null>(null);
  readonly pagamentoAtual = signal<PagamentoResumo | null>(null);
  readonly consultandoCobranca = signal(false);
  readonly verificandoPagamento = signal(false);
  readonly retentandoPagamento = signal(false);
  readonly pixCopiado = signal(false);
  readonly mensagemCopiaPix = signal<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  readonly imagensComFalha = signal<ReadonlySet<number>>(new Set());
  readonly carregando = signal(false);
  readonly erro = signal('');

  readonly calculoFrete = signal<CalculoFreteResponse | null>(null);
  readonly carregandoFrete = signal(false);
  readonly erroFrete = signal('');
  readonly modalidadeFrete = signal<ModalidadeFrete>('ECONOMICO');

  readonly codigoCupomInput = signal('');
  readonly cupomAplicado = signal<ValidarCupomResponse | null>(null);
  readonly validandoCupom = signal(false);
  readonly erroCupom = signal('');

  readonly itensFreteCarrinho = computed(() =>
    this.carrinho.itens().map(({ droneId, quantidade }) => ({ droneId, quantidade })),
  );
  readonly opcaoFreteSelecionada = computed<OpcaoFrete | null>(() =>
    this.calculoFrete()?.opcoes.find((op) => op.modalidade === this.modalidadeFrete()) ?? null,
  );
  readonly valorFreteAtual = computed(() => this.opcaoFreteSelecionada()?.valor ?? 0);
  readonly valorDescontoAtual = computed(() => this.cupomAplicado()?.valorDesconto ?? 0);
  readonly totalEstimado = computed(() =>
    Math.max(0, Math.round((this.carrinho.subtotal() - this.valorDescontoAtual() + this.valorFreteAtual()) * 100) / 100),
  );
  readonly indiceEtapaAtual = computed(() =>
    this.etapasCheckout.findIndex((item) => item.id === this.etapa()),
  );

  private readonly droneService = inject(DroneService);
  private readonly auth = inject(AuthService);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly freteService = inject(FreteService);
  private readonly cupomService = inject(CupomService);
  private readonly pedidoApi = inject(PedidoApiService);
  private readonly enderecoApi = inject(EnderecoApiService);
  private readonly perfilService = inject(PerfilService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private pollingSub?: Subscription;
  private copiaTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly formatarPreco = formatarPreco;
  readonly urlExternaSegura = urlExternaSegura;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.pararPolling();
      if (this.copiaTimerId !== null) {
        clearTimeout(this.copiaTimerId);
        this.copiaTimerId = null;
      }
    });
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

  marcarImagemComFalha(droneId: number): void {
    this.imagensComFalha.update((atual) => {
      const proximo = new Set(atual);
      proximo.add(droneId);
      return proximo;
    });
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
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: ({ perfil, enderecos }) => {
        this.enderecos.set(enderecos.items);
        const dadosPendentes: DadoPessoalPendente[] = [];
        if (!perfil.nomeCompleto?.trim()) {
          dadosPendentes.push({
            campo: 'nomeCompleto',
            rotulo: 'Nome completo',
            descricao: 'Informe o nome que será usado na identificação da compra.',
          });
        }
        if (!perfil.cpf?.trim()) {
          dadosPendentes.push({
            campo: 'cpf',
            rotulo: 'CPF',
            descricao: 'Informe seu CPF para identificar o comprador.',
          });
        }
        if (!perfil.telefone?.trim()) {
          dadosPendentes.push({
            campo: 'telefone',
            rotulo: 'Telefone',
            descricao: 'Informe um telefone com DDD para contato sobre o pedido.',
          });
        }
        this.dadosPessoaisPendentes.set(dadosPendentes);
        if (dadosPendentes.length > 0) {
          this.etapa.set('dados');
          this.carregando.set(false);
          return;
        }
        const principal = enderecos.items.find((endereco) => endereco.principal);
        this.enderecoSelecionado.set(principal?.id ?? enderecos.items[0]?.id ?? null);
        this.etapa.set('endereco');
        this.carregando.set(false);
        this.calcularFreteParaEnderecoSelecionado();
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
    if (this.carregandoFrete()) {
      this.erro.set('Aguarde o cálculo do frete ser concluído.');
      return;
    }
    if (this.erroFrete()) {
      this.erro.set('Não foi possível calcular o frete para o endereço selecionado.');
      return;
    }
    if (this.freteService.disponivel && !this.calculoFrete()) {
      this.erro.set('Calcule o frete do endereço selecionado antes de continuar.');
      return;
    }
    this.erro.set('');
    this.etapa.set('pagamento');
  }

  selecionarEndereco(enderecoId: number): void {
    this.enderecoSelecionado.set(enderecoId);
    this.erro.set('');
    this.calcularFreteParaEnderecoSelecionado();
  }

  selecionarModalidadeFrete(modalidade: ModalidadeFrete): void {
    this.modalidadeFrete.set(modalidade);
    this.erro.set('');
    this.revalidarCupomSeAplicado();
  }

  calcularFreteParaEnderecoSelecionado(): void {
    const enderecoId = this.enderecoSelecionado();
    if (!this.freteService.disponivel || enderecoId === null) {
      return;
    }
    const endereco = this.enderecos().find((e) => e.id === enderecoId);
    const itens = this.itensFreteCarrinho();
    if (!endereco?.cep || itens.length === 0) {
      this.calculoFrete.set(null);
      return;
    }

    this.carregandoFrete.set(true);
    this.erroFrete.set('');
    this.freteService
      .calcular({ cepDestino: endereco.cep, itens })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.calculoFrete.set(resposta);
          this.carregandoFrete.set(false);
          this.revalidarCupomSeAplicado();
        },
        error: (error: unknown) => {
          this.calculoFrete.set(null);
          this.carregandoFrete.set(false);
          this.erroFrete.set(
            extrairMensagemErroApi(error, 'Não foi possível calcular o frete para este endereço.'),
          );
        },
      });
  }

  atualizarCodigoCupomInput(valor: string): void {
    this.codigoCupomInput.set(valor.toUpperCase());
    if (this.erroCupom()) {
      this.erroCupom.set('');
    }
  }

  aplicarCupom(): void {
    if (!this.cupomService.disponivel || this.validandoCupom()) {
      return;
    }
    const codigo = this.codigoCupomInput().trim().toUpperCase();
    if (!codigo) {
      this.erroCupom.set('Informe um código de cupom para aplicar.');
      return;
    }
    const itens = this.itensFreteCarrinho();
    if (itens.length === 0) {
      return;
    }

    this.validandoCupom.set(true);
    this.erroCupom.set('');
    this.cupomService
      .validar({
        codigo,
        itens,
        enderecoId: this.enderecoSelecionado(),
        modalidadeFrete: this.modalidadeFrete(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.cupomAplicado.set(resposta);
          this.codigoCupomInput.set(resposta.codigo);
          this.erroCupom.set('');
          this.validandoCupom.set(false);
        },
        error: (error: unknown) => {
          this.cupomAplicado.set(null);
          this.erroCupom.set(extrairMensagemErroApi(error, 'Cupom inválido ou não elegível para este pedido.'));
          this.validandoCupom.set(false);
        },
      });
  }

  removerCupom(): void {
    this.cupomAplicado.set(null);
    this.codigoCupomInput.set('');
    this.erroCupom.set('');
  }

  private revalidarCupomSeAplicado(): void {
    const aplicado = this.cupomAplicado();
    if (!aplicado || !this.cupomService.disponivel) {
      return;
    }
    const itens = this.itensFreteCarrinho();
    if (itens.length === 0) {
      return;
    }
    this.validandoCupom.set(true);
    this.cupomService
      .validar({
        codigo: aplicado.codigo,
        itens,
        enderecoId: this.enderecoSelecionado(),
        modalidadeFrete: this.modalidadeFrete(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.cupomAplicado.set(resposta);
          this.erroCupom.set('');
          this.validandoCupom.set(false);
        },
        error: (error: unknown) => {
          this.cupomAplicado.set(null);
          this.erroCupom.set(
            extrairMensagemErroApi(error, 'O cupom aplicado não é mais válido para esta opção de entrega.'),
          );
          this.validandoCupom.set(false);
        },
      });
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
    this.mensagemCopiaPix.set(null);
    this.carregando.set(true);

    const payload: CheckoutRequest = {
      enderecoId,
      itens: this.carrinho.itens().map(({ droneId, quantidade }) => ({ droneId, quantidade })),
      metodoPagamento: this.metodoPagamento(),
    };
    if (this.calculoFrete()) {
      payload.modalidadeFrete = this.modalidadeFrete();
    }
    const codigoCupom = this.cupomAplicado()?.codigo;
    if (codigoCupom) {
      payload.codigoCupom = codigoCupom;
    }

    this.checkoutApi.finalizar(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (resposta) => {
        this.carrinho.limpar();
        this.cupomAplicado.set(null);
        this.codigoCupomInput.set('');
        this.erroCupom.set('');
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
    this.pedidoApi.sincronizarPagamento(pedido.pedido.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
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

  retentarPagamento(metodo: MetodoPagamentoCheckout): void {
    const pedido = this.pedidoFinalizado();
    if (!pedido || this.retentandoPagamento() || this.consultandoCobranca()) {
      return;
    }

    this.erro.set('');
    this.pixCopiado.set(false);
    this.mensagemCopiaPix.set(null);
    this.retentandoPagamento.set(true);
    this.pedidoApi.retentarPagamento(pedido.pedido.id, metodo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (novoPagamento) => {
          this.pagamentoAtual.set(novoPagamento);
          this.retentandoPagamento.set(false);
          if (novoPagamento.statusPagamento === 'PROCESSANDO') {
            this.iniciarPollingPagamento(pedido.pedido.id);
          } else if (novoPagamento.statusPagamento === 'APROVADO') {
            this.etapa.set('concluido');
          }
        },
        error: (error: unknown) => {
          this.erro.set(extrairMensagemErroApi(error, 'Não foi possível iniciar uma nova tentativa de pagamento.'));
          this.retentandoPagamento.set(false);
        },
      });
  }

  async copiarCodigoPix(): Promise<void> {
    const codigo = this.pagamentoAtual()?.pixCopiaECola;
    if (!codigo) {
      return;
    }
    if (this.copiaTimerId !== null) {
      clearTimeout(this.copiaTimerId);
      this.copiaTimerId = null;
    }

    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard?.writeText) {
      this.pixCopiado.set(false);
      this.mensagemCopiaPix.set({
        tipo: 'erro',
        texto: 'Não foi possível copiar automaticamente. Selecione e copie o código PIX manualmente.',
      });
      return;
    }

    try {
      await clipboard.writeText(codigo);
      this.pixCopiado.set(true);
      this.mensagemCopiaPix.set({
        tipo: 'sucesso',
        texto: 'Código PIX copiado para a área de transferência.',
      });
      this.copiaTimerId = setTimeout(() => {
        this.pixCopiado.set(false);
        this.copiaTimerId = null;
      }, 3000);
    } catch {
      this.pixCopiado.set(false);
      this.mensagemCopiaPix.set({
        tipo: 'erro',
        texto: 'Falha ao acessar a área de transferência. Copie o código PIX manualmente.',
      });
    }
  }

  voltarParaEndereco(): void {
    this.pararPolling();
    this.pedidoFinalizado.set(null);
    this.pagamentoAtual.set(null);
    this.pixCopiado.set(false);
    this.mensagemCopiaPix.set(null);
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
        takeUntilDestroyed(this.destroyRef),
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
