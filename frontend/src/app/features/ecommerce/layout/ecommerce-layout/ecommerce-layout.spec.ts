import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { EcommerceCatalogSearchService } from '../../../../core/services/EcommerceCatalogSearchService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { Drone } from '../../../../core/models/drone/Drone';
import { EcommerceLayout } from './ecommerce-layout';

function token(claims: Record<string, unknown>): string {
  const base64 = (valor: object) => btoa(JSON.stringify(valor)).replace(/=+$/, '');
  return `${base64({ alg: 'none' })}.${base64(claims)}.assinatura`;
}

const futuro = Math.floor(Date.now() / 1000) + 3600;

describe('EcommerceLayout', () => {
  let fixture: ComponentFixture<EcommerceLayout>;

  async function criar(jwt: string | null): Promise<HTMLElement> {
    localStorage.clear();
    sessionStorage.clear();
    if (jwt) {
      localStorage.setItem('token', jwt);
    }
    await TestBed.configureTestingModule({
      imports: [EcommerceLayout],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();

    fixture = TestBed.createComponent(EcommerceLayout);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => localStorage.clear());

  it('submits the search term to the catalog and navigates to the home', async () => {
    const header = await criar(null);
    const router = TestBed.inject(Router);
    const search = TestBed.inject(EcommerceCatalogSearchService);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const searchSpy = vi.spyOn(search, 'search');
    const input = header.querySelector('#store-search') as HTMLInputElement;
    const form = header.querySelector('.search-form') as HTMLFormElement;

    input.value = '  Mavic  ';
    input.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(searchSpy).toHaveBeenCalledWith('Mavic');
    expect(navigateSpy).toHaveBeenCalledWith(['/home']);
  });

  it('points the compare link to its own page instead of a catalog anchor', async () => {
    const header = await criar(null);
    const link = Array.from(header.querySelectorAll('nav a'))
      .find((a) => a.textContent?.includes('Comparar')) as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/comparar');
  });

  it('offers a login link to visitors instead of the admin profile', async () => {
    const header = await criar(null);

    expect(header.querySelector('.login-link')?.getAttribute('href')).toContain('/login?returnUrl=');
    expect(header.querySelector('.account-trigger')).toBeNull();
    expect(header.querySelector('.admin-link')).toBeNull();
  });

  it('shows the account menu to customers without the admin shortcut', async () => {
    const header = await criar(token({ upn: 'maria', groups: ['CLIENTE'], exp: futuro }));

    expect(header.querySelector('.account-trigger')?.textContent).toContain('maria');
    expect(header.querySelector('.admin-link')).toBeNull();
    expect(header.querySelector('a[href="/perfil"]')).toBeNull();
  });

  it('gives administrators a direct link to the admin panel', async () => {
    const header = await criar(token({ upn: 'admin', groups: ['ADMIN'], exp: futuro }));

    expect(header.querySelector('.admin-link')?.getAttribute('href')).toBe('/admin');

    (header.querySelector('.account-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    const menu = document.querySelector('.account-menu') as HTMLElement;
    expect(menu.querySelector('a[href="/minha-conta/dados"]')).not.toBeNull();
    expect(menu.querySelector('a[href="/admin"]')).not.toBeNull();
  });

  it('toggles the mobile navigation drawer and search bar cleanly and closes them with Escape', async () => {
    const header = await criar(null);
    const menuToggle = header.querySelector('.mobile-menu-toggle') as HTMLButtonElement;
    const searchToggle = header.querySelector('.search-toggle') as HTMLButtonElement;

    expect(header.querySelector('#mobile-store-drawer')).toBeNull();
    menuToggle.click();
    fixture.detectChanges();
    expect(header.querySelector('#mobile-store-drawer')).not.toBeNull();
    expect(menuToggle.getAttribute('aria-expanded')).toBe('true');

    // Abrir busca fecha o menu mobile
    searchToggle.click();
    fixture.detectChanges();
    expect(header.querySelector('#mobile-store-drawer')).toBeNull();
    expect(searchToggle.getAttribute('aria-expanded')).toBe('true');

    // Escape fecha a busca mobile
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(searchToggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('inclui Meus pedidos no menu da conta, no drawer mobile autenticado e no rodapé', async () => {
    const header = await criar(token({ upn: 'maria', groups: ['CLIENTE'], exp: futuro }));

    const menuToggle = header.querySelector('.mobile-menu-toggle') as HTMLButtonElement;
    menuToggle.click();
    fixture.detectChanges();
    expect(header.querySelector('#mobile-store-drawer a[href="/minha-conta/pedidos"]')).not.toBeNull();
    expect(header.querySelector('footer a[href="/minha-conta/pedidos"]')).not.toBeNull();

    (header.querySelector('.account-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    const menu = document.querySelector('.account-menu') as HTMLElement;
    expect(menu.querySelector('a[href="/minha-conta/pedidos"]')).not.toBeNull();
  });

  it('restaura o foco para o botão do menu mobile ao fechar com Escape', async () => {
    const header = await criar(null);
    const menuToggle = header.querySelector('.mobile-menu-toggle') as HTMLButtonElement;

    menuToggle.click();
    fixture.detectChanges();
    expect(header.querySelector('#mobile-store-drawer')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    await Promise.resolve();

    expect(header.querySelector('#mobile-store-drawer')).toBeNull();
    expect(document.activeElement).toBe(menuToggle);
  });

  it('abre o carrinho lateral ao adicionar produto e permite ajustar, remover e ir para pagamento', async () => {
    const header = await criar(null);
    const carrinho = TestBed.inject(CarrinhoService);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const drone = Object.assign(new Drone(), {
      id: 31,
      nome: 'Drone lateral',
      preco: 1250,
      quantidadeDisponivel: 3,
      imagens: [],
    });

    expect(carrinho.adicionar(drone)).toBe('adicionado');
    fixture.detectChanges();

    const drawer = header.querySelector('[role="dialog"][aria-labelledby="cart-drawer-title"]') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain('Drone lateral');
    expect(drawer.textContent?.replace(/\u00a0/g, ' ')).toContain('R$ 1.250,00');

    const aumentar = drawer.querySelector('[aria-label="Aumentar quantidade de Drone lateral"]') as HTMLButtonElement;
    aumentar.click();
    fixture.detectChanges();
    expect(carrinho.itens()[0].quantidade).toBe(2);
    expect(drawer.textContent?.replace(/\u00a0/g, ' ')).toContain('R$ 2.500,00');

    const remover = drawer.querySelector('[aria-label="Remover Drone lateral do carrinho"]') as HTMLButtonElement;
    remover.click();
    fixture.detectChanges();
    expect(carrinho.itens()).toEqual([]);

    carrinho.adicionar(drone);
    fixture.detectChanges();
    const pagamentoButton = Array.from(header.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Ir para o pagamento')) as HTMLButtonElement;
    pagamentoButton.click();

    expect(navigateSpy).toHaveBeenCalledWith(['/carrinho']);
    expect(carrinho.drawerAberto()).toBe(false);
  });
});
