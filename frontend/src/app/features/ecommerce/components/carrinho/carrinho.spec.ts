import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import {
  CheckoutRequest,
  CheckoutResponse,
  PagamentoResumo,
  PedidoDetalhe,
} from '../../../../core/models/checkout/Checkout';
import { Drone } from '../../../../core/models/drone/Drone';
import { Endereco } from '../../../../core/models/endereco/Endereco';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { CheckoutApiService } from '../../../../core/services/CheckoutApiService';
import { DroneService } from '../../../../core/services/DroneService';
import { EnderecoApiService } from '../../../../core/services/EnderecoApiService';
import { FreteService } from '../../../../core/services/FreteService';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { PerfilService } from '../../../../core/services/PerfilService';
import { Carrinho } from './carrinho';

describe('Carrinho', () => {
  const endereco: Endereco = {
    id: 21,
    rua: 'Rua de teste, 10',
    bairro: 'Centro',
    cidade: { id: 1, nome: 'São Paulo', estado: { id: 1, nome: 'SP' } },
    cep: '01000-000',
    principal: true,
  };

  const checkoutInicialCartao: CheckoutResponse = {
    pedido: { id: 99, valorTotal: 1500, statusPedido: 'PENDENTE' },
    metodoPagamento: 'CARTAO',
    pagamentoId: 55,
    statusPagamento: 'PROCESSANDO',
    codigoPixDemonstracao: null,
    expiraEm: '2026-12-01T18:00:00',
  };

  const pagamentoCartaoPendente: PagamentoResumo = {
    id: 55,
    metodo: 'CARTAO',
    valor: 1500,
    statusPagamento: 'PENDENTE',
    invoiceUrl: 'https://sandbox.asaas.com/i/pay_card_55',
    pixQrCodeBase64: null,
    pixCopiaECola: null,
    pixExpiracao: null,
    motivoRecusa: null,
    criadoEm: '2026-11-30T18:00:00',
    pagoEm: null,
  };

  const pagamentoPixPendente: PagamentoResumo = {
    id: 56,
    metodo: 'PIX',
    valor: 1500,
    statusPagamento: 'PENDENTE',
    invoiceUrl: 'https://sandbox.asaas.com/i/pay_pix_56',
    pixQrCodeBase64: 'AAAABBBB',
    pixCopiaECola: '000201010212PIXASAAS',
    pixExpiracao: '2026-12-01T18:00:00',
    motivoRecusa: null,
    criadoEm: '2026-11-30T18:00:00',
    pagoEm: null,
  };

  const pedidoPago: PedidoDetalhe = {
    id: 99,
    dataPedido: '2026-11-30T18:00:00',
    valorTotal: 1500,
    statusPedido: 'PAGO',
    usuarioId: 2,
    itens: [{ id: 1, droneId: 8, quantidade: 1, precoUnitario: 1500, subtotal: 1500 }],
    rua: 'Rua de teste, 10',
    bairro: 'Centro',
    cidade: 'São Paulo',
    estado: 'SP',
    cep: '01000-000',
    expiraEm: '2026-12-01T18:00:00',
    codigoRastreio: null,
    enviadoEm: null,
    entregueEm: null,
    ultimoPagamento: { ...pagamentoPixPendente, statusPagamento: 'APROVADO' },
    pagamentos: [{ ...pagamentoPixPendente, statusPagamento: 'APROVADO' }],
  };

  const authService = { isAuthenticated: vi.fn(() => false) };
  const checkoutApi = {
    finalizar: vi.fn((_dados: CheckoutRequest) => of(checkoutInicialCartao)),
  };
  const pedidoApi = {
    obterPagamentoAtual: vi.fn((_pedidoId: number) => of(pagamentoCartaoPendente)),
    sincronizarPagamento: vi.fn((_pedidoId: number) => of(pedidoPago)),
    retentarPagamento: vi.fn((_pedidoId: number, metodo: string) => of({ ...pagamentoPixPendente, metodo })),
  };
  const enderecoApi = {
    listar: vi.fn(() => of({ items: [endereco], page: 0, pageSize: 100, totalItems: 1, totalPages: 1 })),
  };
  const perfilService = {
    obterPerfil: vi.fn(() => of({
      login: 'cliente',
      nomeCompleto: 'Cliente de teste',
      email: 'cliente@example.com',
      cpf: '12345678901',
      telefone: '',
    })),
  };
  const droneService = {
    obterUrlImagem: vi.fn((imagem: { caminho: string }) => `http://localhost:8080${imagem.caminho}`),
  };
  const freteService = {
    disponivel: true,
    calcular: vi.fn(() => of({
      cepDestino: '01000-000',
      ufDestino: 'SP',
      regiaoDestino: 'Sudeste',
      pesoTotalGramas: 350,
      subtotalItens: 1500,
      valorMinimoFreteGratis: 5000,
      opcoes: [
        {
          modalidade: 'ECONOMICO' as const,
          nome: 'Frete Econômico (PAC)',
          valor: 49.9,
          valorOriginal: 49.9,
          gratis: false,
          prazoDiasUteis: 7,
          descricao: 'Entrega padrão',
        },
        {
          modalidade: 'EXPRESSO' as const,
          nome: 'Frete Expresso (SEDEX)',
          valor: 89.9,
          valorOriginal: 89.9,
          gratis: false,
          prazoDiasUteis: 3,
          descricao: 'Entrega prioritária',
        },
      ],
    })),
  };

  beforeEach(async () => {
    localStorage.removeItem('skyline.carrinho');
    localStorage.removeItem('skyline.carrinho:visitante');
    await TestBed.configureTestingModule({
      imports: [Carrinho],
      providers: [
        provideRouter([]),
        { provide: DroneService, useValue: droneService },
        { provide: AuthService, useValue: authService },
        { provide: CheckoutApiService, useValue: checkoutApi },
        { provide: PedidoApiService, useValue: pedidoApi },
        { provide: EnderecoApiService, useValue: enderecoApi },
        { provide: FreteService, useValue: freteService },
        { provide: PerfilService, useValue: perfilService },
      ],
    }).compileComponents();
    authService.isAuthenticated.mockReturnValue(false);
    checkoutApi.finalizar.mockImplementation((dados) => of({
      ...checkoutInicialCartao,
      metodoPagamento: dados.metodoPagamento,
    }));
    pedidoApi.obterPagamentoAtual.mockReturnValue(of(pagamentoCartaoPendente));
    pedidoApi.sincronizarPagamento.mockReturnValue(of(pedidoPago));
    enderecoApi.listar.mockReturnValue(of({
      items: [endereco],
      page: 0,
      pageSize: 100,
      totalItems: 1,
      totalPages: 1,
    }));
    perfilService.obterPerfil.mockReturnValue(of({
      login: 'cliente',
      nomeCompleto: 'Cliente de teste',
      email: 'cliente@example.com',
      cpf: '12345678901',
      telefone: '(63) 99999-1111',
    }));
  });

  it('shows the empty state and links back to the catalog', () => {
    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Seu carrinho está vazio');
    expect(fixture.nativeElement.querySelector('a[routerLink="/home"]')?.getAttribute('href')).toBe('/home');
  });

  it('renders subtotal, updates quantity, and removes an item', () => {
    const service = TestBed.inject(CarrinhoService);
    const drone = Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone no carrinho',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [],
    });
    service.adicionar(drone);
    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Drone no carrinho');
    expect(fixture.nativeElement.textContent.replace(/\u00a0/g, ' ')).toContain('R$ 1.500,00');

    const increase = fixture.nativeElement.querySelector('[aria-label="Aumentar quantidade de Drone no carrinho"]') as HTMLButtonElement;
    increase.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.replace(/\u00a0/g, ' ')).toContain('R$ 3.000,00');

    const remove = fixture.nativeElement.querySelector('[aria-label="Remover Drone no carrinho do carrinho"]') as HTMLButtonElement;
    remove.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Seu carrinho está vazio');
  });

  it('requires login only when a visitor starts checkout', () => {
    const service = TestBed.inject(CarrinhoService);
    service.adicionar(Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone no carrinho',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [],
    }));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate');
    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const checkoutButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    checkoutButton.click();

    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/carrinho?checkout=true' },
    });
  });

  it('shows an explicit personal-data step when required profile fields are missing', () => {
    const service = TestBed.inject(CarrinhoService);
    service.adicionar(Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone no carrinho',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [],
    }));
    authService.isAuthenticated.mockReturnValue(true);
    perfilService.obterPerfil.mockReturnValueOnce(of({
      login: 'cliente',
      nomeCompleto: '',
      email: 'cliente@example.com',
      cpf: '',
      telefone: '',
    }));

    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const checkoutButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    checkoutButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Complete seus dados pessoais');
    expect(fixture.nativeElement.textContent).toContain('Nome completo');
    expect(fixture.nativeElement.textContent).toContain('CPF');
    expect(fixture.nativeElement.textContent).toContain('Telefone');
    expect(fixture.nativeElement.querySelector('[aria-current="step"]')?.textContent).toContain('Dados pessoais');
    expect(fixture.nativeElement.querySelector('a[href="/minha-conta/dados"]')).toBeTruthy();
  });

  it('makes the address requirement explicit when the customer has no addresses', () => {
    const service = TestBed.inject(CarrinhoService);
    service.adicionar(Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone no carrinho',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [],
    }));
    authService.isAuthenticated.mockReturnValue(true);
    enderecoApi.listar.mockReturnValueOnce(of({
      items: [],
      page: 0,
      pageSize: 100,
      totalItems: 0,
      totalPages: 0,
    }));

    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const checkoutButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    checkoutButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Cadastre o endereço de entrega');
    expect(fixture.nativeElement.textContent).toContain('precisa cadastrar pelo menos um endereço');
    expect(fixture.nativeElement.querySelector('[aria-current="step"]')?.textContent).toContain('Endereço');
    expect(fixture.nativeElement.querySelector('a[href="/minha-conta/enderecos"]')).toBeTruthy();
  });

  it('creates an async card checkout without card details and shows the secure Asaas link after polling', async () => {
    const service = TestBed.inject(CarrinhoService);
    service.adicionar(Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone no carrinho',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [],
    }));
    authService.isAuthenticated.mockReturnValue(true);
    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const checkoutButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    checkoutButton.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Rua de teste, 10');

    const continueButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para pagamento')) as HTMLButtonElement;
    continueButton.click();
    fixture.detectChanges();

    const cardOption = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Cartão de Crédito')) as HTMLButtonElement;
    cardOption.click();
    fixture.detectChanges();
    const createOrderButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Finalizar pedido')) as HTMLButtonElement;
    createOrderButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();

    const request = checkoutApi.finalizar.mock.calls[0][0];
    expect(request).toEqual({
      enderecoId: 21,
      itens: [{ droneId: 8, quantidade: 1 }],
      metodoPagamento: 'CARTAO',
      modalidadeFrete: 'ECONOMICO',
    });
    expect(Object.keys(request)).toEqual(['enderecoId', 'itens', 'metodoPagamento', 'modalidadeFrete']);
    expect(service.itens()).toHaveLength(0);
    expect(pedidoApi.obterPagamentoAtual).toHaveBeenCalledWith(99);
    expect(fixture.nativeElement.textContent).toContain('Nenhum dado de cartão foi solicitado ou armazenado');
    const linkAsaas = fixture.nativeElement.querySelector('a[href="https://sandbox.asaas.com/i/pay_card_55"]');
    expect(linkAsaas).toBeTruthy();
  });

  it('displays native PIX QR code after polling and advances to confirmed when synchronized as PAGO', async () => {
    const service = TestBed.inject(CarrinhoService);
    service.adicionar(Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone no carrinho',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [],
    }));
    authService.isAuthenticated.mockReturnValue(true);
    pedidoApi.obterPagamentoAtual.mockReturnValue(of(pagamentoPixPendente));

    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const checkoutButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    checkoutButton.click();
    fixture.detectChanges();

    const continueButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Continuar para pagamento')) as HTMLButtonElement;
    continueButton.click();
    fixture.detectChanges();

    const createOrderButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Finalizar pedido')) as HTMLButtonElement;
    createOrderButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('000201010212PIXASAAS');
    expect(fixture.nativeElement.querySelector('img[alt="QR Code PIX do pedido"]')).toBeTruthy();

    const syncButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button: HTMLButtonElement) => button.textContent.includes('Já paguei — verificar status')) as HTMLButtonElement;
    syncButton.click();
    fixture.detectChanges();

    expect(pedidoApi.sincronizarPagamento).toHaveBeenCalledWith(99);
    expect(fixture.nativeElement.textContent).toContain('Pedido #99 confirmado');
  });

  it('exibe fallback na imagem quebrada, permite retentar pagamento recusado inline e anuncia cópia do PIX', async () => {
    const service = TestBed.inject(CarrinhoService);
    service.adicionar(Object.assign(new Drone(), {
      id: 8,
      nome: 'Drone com imagem quebrada',
      preco: 1500,
      quantidadeDisponivel: 3,
      imagens: [{ id: 5, caminho: '/falha.jpg', principal: true, ordem: 1 }],
    }));
    authService.isAuthenticated.mockReturnValue(true);

    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('img[alt="Drone com imagem quebrada"]') as HTMLImageElement;
    expect(img).not.toBeNull();
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img[alt="Drone com imagem quebrada"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-drone-mark')).not.toBeNull();

    pedidoApi.obterPagamentoAtual.mockReturnValueOnce(of({
      ...pagamentoCartaoPendente,
      statusPagamento: 'RECUSADO',
      motivoRecusa: 'Cartão recusado pelo emissor',
    }));
    pedidoApi.retentarPagamento.mockReturnValueOnce(of(pagamentoPixPendente));

    const checkoutButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    checkoutButton.click();
    fixture.detectChanges();

    const continueButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent.includes('Continuar para pagamento')) as HTMLButtonElement;
    continueButton.click();
    fixture.detectChanges();

    const createOrderButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent.includes('Finalizar pedido')) as HTMLButtonElement;
    createOrderButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Pagamento recusado');
    const retryPixBtn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent.includes('Retentar via PIX')) as HTMLButtonElement;
    expect(retryPixBtn).toBeTruthy();

    retryPixBtn.click();
    fixture.detectChanges();

    expect(pedidoApi.retentarPagamento).toHaveBeenCalledWith(99, 'PIX');
    expect(fixture.nativeElement.textContent).toContain('000201010212PIXASAAS');

    const descriptorOriginal = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    try {
      const writeText = vi.fn().mockResolvedValueOnce(undefined);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

      const copyBtn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent.includes('Copiar código PIX')) as HTMLButtonElement;
      copyBtn.click();
      await Promise.resolve();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[role="status"][aria-live="polite"]')?.textContent)
        .toContain('Código PIX copiado para a área de transferência.');
    } finally {
      if (descriptorOriginal) {
        Object.defineProperty(navigator, 'clipboard', descriptorOriginal);
      } else {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      }
    }
  });
});
