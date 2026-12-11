import { A11yModule } from '@angular/cdk/a11y';
import { Component, DestroyRef, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ItemCarrinho } from '../../../../core/models/carrinho/ItemCarrinho';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { DroneService } from '../../../../core/services/DroneService';
import { ComparacaoService } from '../../../../core/services/ComparacaoService';
import { EcommerceCatalogSearchService } from '../../../../core/services/EcommerceCatalogSearchService';
import { DroneMarkComponent } from '../../../../shared/components/drone-mark/drone-mark';
import { ThemeToggleComponent } from '../../../../shared/components/theme-toggle/theme-toggle';
import { formatarPreco } from '../../../../shared/utils/drone-formatters';

@Component({
  imports: [A11yModule, DroneMarkComponent, FormsModule, MatDividerModule, MatIconModule, MatMenuModule, RouterLink, RouterLinkActive, RouterOutlet, ThemeToggleComponent],
  selector: 'app-ecommerce-layout',
  styleUrl: './ecommerce-layout.css',
  templateUrl: './ecommerce-layout.html',
})
export class EcommerceLayout {
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);
  readonly carrinho = inject(CarrinhoService);
  readonly comparacao = inject(ComparacaoService);
  private readonly droneService = inject(DroneService);
  readonly menuMobileAberto = signal(false);
  readonly buscaMobileAberta = signal(false);
  termoBusca = '';
  readonly formatarPreco = formatarPreco;

  private readonly campoBusca = viewChild<ElementRef<HTMLInputElement>>('campoBusca');
  private readonly menuToggleBtn = viewChild<ElementRef<HTMLButtonElement>>('menuToggleBtn');
  private readonly buscaToggleBtn = viewChild<ElementRef<HTMLButtonElement>>('buscaToggleBtn');

  constructor(
    private readonly router: Router,
    private readonly catalogSearch: EcommerceCatalogSearchService,
  ) {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.menuMobileAberto.set(false);
        this.carrinho.fecharDrawer();
      });
  }

  @HostListener('document:keydown.escape')
  fecharOverlays(): void {
    if (this.carrinho.drawerAberto()) {
      this.carrinho.fecharDrawer();
      return;
    }
    if (this.menuMobileAberto()) {
      this.menuMobileAberto.set(false);
      queueMicrotask(() => this.menuToggleBtn()?.nativeElement.focus());
    }
    if (this.buscaMobileAberta()) {
      this.buscaMobileAberta.set(false);
      queueMicrotask(() => this.buscaToggleBtn()?.nativeElement.focus());
    }
  }

  fecharDrawer(): void {
    this.carrinho.fecharDrawer();
  }

  irParaPagamento(): void {
    this.carrinho.fecharDrawer();
    void this.router.navigate(['/carrinho']);
  }

  alterarQuantidade(droneId: number, quantidade: number): void {
    this.carrinho.definirQuantidade(droneId, quantidade);
  }

  removerDoCarrinho(droneId: number): void {
    this.carrinho.remover(droneId);
  }

  obterUrlImagem(item: ItemCarrinho): string {
    return item.imagem ? this.droneService.obterUrlImagem(item.imagem) : '';
  }

  alternarMenuMobile(): void {
    const proximo = !this.menuMobileAberto();
    this.menuMobileAberto.set(proximo);
    if (proximo) {
      this.buscaMobileAberta.set(false);
    } else {
      queueMicrotask(() => this.menuToggleBtn()?.nativeElement.focus());
    }
  }

  alternarBuscaMobile(): void {
    const proximo = !this.buscaMobileAberta();
    this.buscaMobileAberta.set(proximo);
    if (proximo) {
      this.menuMobileAberto.set(false);
      queueMicrotask(() => this.campoBusca()?.nativeElement.focus());
    } else {
      queueMicrotask(() => this.buscaToggleBtn()?.nativeElement.focus());
    }
  }

  fecharMenuMobile(restaurarFoco = false): void {
    this.menuMobileAberto.set(false);
    if (restaurarFoco) {
      queueMicrotask(() => this.menuToggleBtn()?.nativeElement.focus());
    }
  }

  pesquisar(): void {
    const termo = this.termoBusca.trim();
    this.termoBusca = termo;
    this.buscaMobileAberta.set(false);
    this.menuMobileAberto.set(false);
    this.catalogSearch.search(termo);
    void this.router.navigate(['/home']);
  }

  /** Página atual, para o login devolver o visitante ao mesmo lugar. */
  urlAtual(): string {
    return this.router.url;
  }

  sair(): void {
    this.menuMobileAberto.set(false);
    this.auth.logout();
    void this.router.navigate(['/']);
  }
}
