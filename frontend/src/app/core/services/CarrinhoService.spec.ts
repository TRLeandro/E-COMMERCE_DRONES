import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Drone } from '../models/drone/Drone';
import { CarrinhoService } from './CarrinhoService';
import { AuthService } from './auth/AuthService';

function criarDrone(id: number, preco: number, estoque: number): Drone {
  return Object.assign(new Drone(), {
    id,
    nome: `Drone ${id}`,
    preco,
    quantidadeDisponivel: estoque,
    imagens: [],
  });
}

describe('CarrinhoService', () => {
  let service: CarrinhoService;
  const usuario = signal<string | null>(null);

  beforeEach(() => {
    localStorage.removeItem('skyline.carrinho');
    localStorage.removeItem('skyline.carrinho:visitante');
    localStorage.removeItem('skyline.carrinho:usuario-a');
    localStorage.removeItem('skyline.carrinho:usuario-b');
    usuario.set(null);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { usuario } }],
    });
    service = TestBed.inject(CarrinhoService);
  });

  it('adds items, aggregates quantities and persists them in local storage', () => {
    expect(service.adicionar(criarDrone(1, 1250, 3))).toBe('adicionado');
    expect(service.adicionar(criarDrone(1, 1300, 3))).toBe('adicionado');
    expect(service.adicionar(criarDrone(2, 2200, 2))).toBe('adicionado');

    expect(service.quantidadeItens()).toBe(3);
    expect(service.subtotal()).toBe(4800);
    expect(service.itens()[0]).toMatchObject({ quantidade: 2, preco: 1300 });
    expect(JSON.parse(localStorage.getItem('skyline.carrinho:visitante') ?? '[]')).toHaveLength(2);

    const restored = TestBed.runInInjectionContext(() => new CarrinhoService());
    expect(restored.itens()).toEqual(service.itens());
    expect(restored.subtotal()).toBe(4800);
  });

  it('prevents adding or changing quantities beyond available stock', () => {
    const drone = criarDrone(4, 1500, 1);
    expect(service.adicionar(drone)).toBe('adicionado');
    expect(service.adicionar(drone)).toBe('limite-estoque');
    expect(service.definirQuantidade(4, 2)).toBe(false);
    expect(service.definirQuantidade(4, 1)).toBe(true);
    expect(service.adicionar(criarDrone(5, 800, 0))).toBe('indisponivel');

    expect(service.quantidadeItens()).toBe(1);
  });

  it('removes items and recalculates the total', () => {
    service.adicionar(criarDrone(1, 1000, 2));
    service.adicionar(criarDrone(2, 2000, 1));

    service.remover(1);

    expect(service.itens().map((item) => item.droneId)).toEqual([2]);
    expect(service.subtotal()).toBe(2000);
  });

  it('usa o precoPromocional vigente ao adicionar drone ao carrinho', () => {
    const promo = Object.assign(criarDrone(9, 5000, 3), { precoPromocional: 4250 });
    expect(service.adicionar(promo)).toBe('adicionado');
    expect(service.itens()[0].preco).toBe(4250);
    expect(service.subtotal()).toBe(4250);
  });

  it('isola os itens persistidos entre usuários diferentes', () => {
    usuario.set('usuario-a');
    TestBed.flushEffects();
    service.adicionar(criarDrone(1, 1250, 3));

    usuario.set('usuario-b');
    TestBed.flushEffects();
    expect(service.itens()).toEqual([]);

    service.adicionar(criarDrone(2, 2200, 2));
    usuario.set('usuario-a');
    TestBed.flushEffects();
    expect(service.itens().map((item) => item.droneId)).toEqual([1]);

    usuario.set('usuario-b');
    TestBed.flushEffects();
    expect(service.itens().map((item) => item.droneId)).toEqual([2]);
  });
});
