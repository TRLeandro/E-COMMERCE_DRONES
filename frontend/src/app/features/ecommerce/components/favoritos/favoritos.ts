import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { Drone, DroneImagem } from '../../../../core/models/drone/Drone';
import { PagedResponse } from '../../../../core/models/PagedResponse';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService, ResultadoAdicaoCarrinho } from '../../../../core/services/CarrinhoService';
import { DroneService } from '../../../../core/services/DroneService';
import { FavoritoService } from '../../../../core/services/FavoritoService';
import { DroneMarkComponent } from '../../../../shared/components/drone-mark/drone-mark';
import { TituloPagina } from '../../../../shared/components/titulo-pagina/titulo-pagina';
import { formatarPreco, possuiPromocaoVigente, precoEfetivoDrone } from '../../../../shared/utils/drone-formatters';

@Component({
  imports: [DroneMarkComponent, MatIconModule, RouterLink, TituloPagina],
  selector: 'app-favoritos',
  styleUrl: './favoritos.css',
  templateUrl: './favoritos.html',
  host: { class: 'block min-w-0' },
})
export class Favoritos implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly carrinho = inject(CarrinhoService);
  private readonly pageSize = 12;
  readonly formatarPreco = formatarPreco;
  readonly possuiPromocaoVigente = possuiPromocaoVigente;
  readonly precoEfetivoDrone = precoEfetivoDrone;
  readonly drones = signal<Drone[]>([]);
  readonly pagina = signal(0);
  readonly totalPaginas = signal(0);
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly mensagemSucesso = signal('');
  readonly dronesEmRemocao = signal<ReadonlySet<number>>(new Set());
  readonly imagensComFalha = signal<ReadonlySet<number>>(new Set());
  readonly mensagensCarrinho = signal<Readonly<Record<number, string>>>({});

  constructor(
    private readonly favoritoService: FavoritoService,
    private readonly droneService: DroneService,
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: '/favoritos' } });
      return;
    }

    this.carregarPagina(0);
  }

  carregarPagina(pagina: number): void {
    this.carregando.set(true);
    this.erro.set('');
    this.favoritoService.listar(pagina, this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta: PagedResponse<Drone>) => {
          this.drones.set(resposta.items);
          this.pagina.set(resposta.page);
          this.totalPaginas.set(resposta.totalPages);
          this.imagensComFalha.set(new Set());
          this.carregando.set(false);
        },
        error: (error: unknown) => {
          console.error('Erro ao carregar favoritos:', error);
          this.erro.set('Não foi possível carregar seus favoritos. Tente novamente.');
          this.carregando.set(false);
        },
      });
  }

  removerFavorito(drone: Drone): void {
    if (this.dronesEmRemocao().has(drone.id)) {
      return;
    }

    this.atualizarEmRemocao(drone.id, true);
    this.erro.set('');
    this.mensagemSucesso.set('');
    this.favoritoService.remover(drone.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const proximaPagina = this.drones().length === 1 && this.pagina() > 0
            ? this.pagina() - 1
            : this.pagina();
          this.mensagemSucesso.set(`${drone.nome} foi removido dos favoritos.`);
          this.atualizarEmRemocao(drone.id, false);
          this.carregarPagina(proximaPagina);
        },
        error: (error: unknown) => {
          console.error('Erro ao remover favorito:', error);
          this.erro.set('Não foi possível remover este drone dos favoritos. Tente novamente.');
          this.atualizarEmRemocao(drone.id, false);
        },
      });
  }

  imagemPrincipal(drone: Drone): DroneImagem | undefined {
    return drone.imagens?.find((imagem) => imagem.principal);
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

  adicionarAoCarrinho(drone: Drone): void {
    if (this.carrinho.contem(drone.id)) {
      this.carrinho.remover(drone.id);
      this.mensagensCarrinho.update((mensagens) => ({
        ...mensagens,
        [drone.id]: `${drone.nome} foi removido do carrinho.`,
      }));
      return;
    }

    const resultado = this.carrinho.adicionar(drone);
    this.mensagensCarrinho.update((mensagens) => ({
      ...mensagens,
      [drone.id]: this.mensagemResultadoCarrinho(drone.nome, resultado),
    }));
  }

  private mensagemResultadoCarrinho(nome: string, resultado: ResultadoAdicaoCarrinho): string {
    switch (resultado) {
      case 'adicionado':
        return `${nome} foi adicionado ao carrinho.`;
      case 'indisponivel':
        return `${nome} está sem estoque disponível.`;
      case 'limite-estoque':
        return `Você já adicionou ao carrinho todas as unidades disponíveis de ${nome}.`;
      case 'produto-invalido':
        return 'Não foi possível adicionar este drone ao carrinho.';
    }
  }

  private atualizarEmRemocao(droneId: number, removendo: boolean): void {
    const ids = new Set(this.dronesEmRemocao());
    if (removendo) {
      ids.add(droneId);
    } else {
      ids.delete(droneId);
    }
    this.dronesEmRemocao.set(ids);
  }
}
