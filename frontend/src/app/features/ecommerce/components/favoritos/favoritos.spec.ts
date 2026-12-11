import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { Drone } from '../../../../core/models/drone/Drone';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { DroneService } from '../../../../core/services/DroneService';
import { FavoritoService } from '../../../../core/services/FavoritoService';
import { Favoritos } from './favoritos';

describe('Favoritos', () => {
  let fixture: ComponentFixture<Favoritos>;
  let component: Favoritos;
  const drone = Object.assign(new Drone(), {
    id: 31,
    nome: 'Drone salvo',
    preco: 2750,
    imagens: [],
  });
  const page = {
    items: [drone],
    page: 0,
    pageSize: 12,
    totalItems: 1,
    totalPages: 1,
  };
  const favoritoService = {
    listar: vi.fn().mockReturnValue(of(page)),
    remover: vi.fn().mockReturnValue(of('ok')),
  };
  const droneService = { obterUrlImagem: vi.fn() };
  const authService = { isAuthenticated: vi.fn().mockReturnValue(true) };
  let router: Router;

  beforeEach(async () => {
    favoritoService.listar.mockClear();
    favoritoService.remover.mockClear();
    authService.isAuthenticated.mockReturnValue(true);
    await TestBed.configureTestingModule({
      imports: [Favoritos],
      providers: [
        provideRouter([]),
        { provide: FavoritoService, useValue: favoritoService },
        { provide: DroneService, useValue: droneService },
        { provide: AuthService, useValue: authService },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockClear();
    fixture = TestBed.createComponent(Favoritos);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads and renders the authenticated user favorites', () => {
    expect(favoritoService.listar).toHaveBeenCalledWith(0, 12);
    expect(fixture.nativeElement.textContent).toContain('Drone salvo');
  });

  it('removes a favorite and refreshes the current page', () => {
    const removeButton = fixture.nativeElement.querySelector('.favorite-details button') as HTMLButtonElement;
    removeButton.click();
    fixture.detectChanges();

    expect(favoritoService.remover).toHaveBeenCalledWith(31);
    expect(favoritoService.listar).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent).toContain('foi removido dos favoritos');
  });

  it('redirects unauthenticated users to login instead of requesting favorites', () => {
    authService.isAuthenticated.mockReturnValue(false);
    const unauthenticatedFixture = TestBed.createComponent(Favoritos);
    unauthenticatedFixture.detectChanges();

    expect(router.navigate).toHaveBeenCalledWith(
      ['/login'],
      { queryParams: { returnUrl: '/favoritos' } },
    );
    expect(favoritoService.listar).toHaveBeenCalledTimes(1);
  });

  it('exibe fallback app-drone-mark quando imagem do favorito falha e permite adicionar ao carrinho', () => {
    localStorage.removeItem('skyline.carrinho');
    localStorage.removeItem('skyline.carrinho:visitante');
    const comImagem = Object.assign(new Drone(), {
      id: 32,
      nome: 'Drone com foto',
      preco: 3500,
      quantidadeDisponivel: 2,
      imagens: [{ id: 1, caminho: '/quebrada.jpg', principal: true, ordem: 1 }],
    });
    const esgotado = Object.assign(new Drone(), {
      id: 33,
      nome: 'Drone esgotado',
      preco: 4200,
      quantidadeDisponivel: 0,
      imagens: [],
    });
    droneService.obterUrlImagem.mockReturnValue('http://localhost:8080/quebrada.jpg');
    component.drones.set([comImagem, esgotado]);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.favorite-visual img') as HTMLImageElement;
    expect(img).not.toBeNull();
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.favorite-visual img')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.favorite-visual app-drone-mark')).toHaveLength(2);

    const botoesCarrinho = fixture.nativeElement.querySelectorAll('.favorite-cart-btn') as NodeListOf<HTMLButtonElement>;
    expect(botoesCarrinho[0].disabled).toBe(false);
    expect(botoesCarrinho[1].disabled).toBe(true);
    expect(botoesCarrinho[1].textContent).toContain('Esgotado');

    botoesCarrinho[0].click();
    fixture.detectChanges();

    expect(TestBed.inject(CarrinhoService).itens().map((i) => i.droneId)).toContain(32);
    expect(fixture.nativeElement.textContent).toContain('Drone com foto foi adicionado ao carrinho.');
    expect(botoesCarrinho[0].textContent).toContain('Adicionado no carrinho');
    expect(botoesCarrinho[0].classList.contains('adicionado')).toBe(true);

    botoesCarrinho[0].click();
    fixture.detectChanges();

    expect(TestBed.inject(CarrinhoService).itens().map((i) => i.droneId)).not.toContain(32);
    expect(fixture.nativeElement.textContent).toContain('Drone com foto foi removido do carrinho.');
    expect(botoesCarrinho[0].textContent).toContain('Adicionar ao carrinho');
    expect(botoesCarrinho[0].classList.contains('adicionado')).toBe(false);
  });
});
