import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Drone } from '../../../../core/models/drone/Drone';
import { Endereco } from '../../../../core/models/endereco/Endereco';
import { AuthService } from '../../../../core/services/auth/AuthService';
import { CarrinhoService } from '../../../../core/services/CarrinhoService';
import { CheckoutApiService } from '../../../../core/services/CheckoutApiService';
import { CupomService } from '../../../../core/services/CupomService';
import { DroneService } from '../../../../core/services/DroneService';
import { EnderecoApiService } from '../../../../core/services/EnderecoApiService';
import { FreteService } from '../../../../core/services/FreteService';
import { PedidoApiService } from '../../../../core/services/PedidoApiService';
import { PerfilService } from '../../../../core/services/PerfilService';
import { Carrinho } from './carrinho';

describe('Carrinho (Frete e Cupons no Checkout)', () => {
  const endereco: Endereco = {
    id: 21,
    rua: 'Av. Paulista, 1000',
    bairro: 'Bela Vista',
    cidade: { id: 1, nome: 'São Paulo', estado: { id: 1, nome: 'SP' } },
    cep: '01310-100',
    principal: true,
  };

  const freteResposta = {
    cepDestino: '01310-100',
    ufDestino: 'SP',
    regiaoDestino: 'Sudeste',
    pesoTotalGramas: 350,
    subtotalItens: 899,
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
  };

  const freteService = {
    disponivel: true,
    calcular: vi.fn(() => of(freteResposta)),
  };

  const cupomService = {
    disponivel: true,
    validar: vi.fn(),
  };

  const checkoutApi = {
    finalizar: vi.fn(() =>
      of({
        pedido: {
          id: 77,
          subtotalItens: 899,
          valorDesconto: 89.9,
          cupomCodigo: 'BEMVINDO10',
          modalidadeFrete: 'EXPRESSO',
          valorFrete: 89.9,
          prazoEntregaDias: 3,
          valorTotal: 899,
          statusPedido: 'PENDENTE',
        },
        metodoPagamento: 'PIX',
        pagamentoId: 88,
        statusPagamento: 'PENDENTE',
        codigoPixDemonstracao: null,
        pixQrCodeBase64: 'QRBASE64',
        pixCopiaECola: 'PIXCOPIA',
      }),
    ),
  };

  beforeEach(async () => {
    localStorage.removeItem('skyline.carrinho');
    localStorage.removeItem('skyline.carrinho:visitante');
    freteService.calcular.mockClear();
    cupomService.validar.mockReset();
    checkoutApi.finalizar.mockClear();

    await TestBed.configureTestingModule({
      imports: [Carrinho],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => true } },
        { provide: DroneService, useValue: { obterUrlImagem: () => '' } },
        { provide: CheckoutApiService, useValue: checkoutApi },
        { provide: FreteService, useValue: freteService },
        { provide: CupomService, useValue: cupomService },
        {
          provide: PedidoApiService,
          useValue: {
            obterPagamentoAtual: vi.fn(),
            sincronizarPagamento: vi.fn(),
            retentarPagamento: vi.fn(),
          },
        },
        {
          provide: EnderecoApiService,
          useValue: {
            listar: () => of({ items: [endereco], page: 0, pageSize: 100, totalItems: 1, totalPages: 1 }),
          },
        },
        {
          provide: PerfilService,
          useValue: {
            obterPerfil: () =>
              of({
                login: 'cliente',
                nomeCompleto: 'Cliente Teste',
                email: 'c@example.com',
                cpf: '12345678901',
                telefone: '(63) 99999-1111',
              }),
          },
        },
      ],
    }).compileComponents();
  });

  it('calculates shipping, applies/removes coupon and submits modalidadeFrete + codigoCupom on checkout', () => {
    const carrinhoService = TestBed.inject(CarrinhoService);
    carrinhoService.adicionar(
      Object.assign(new Drone(), {
        id: 9,
        nome: 'Ryze Tello',
        preco: 899,
        quantidadeDisponivel: 5,
        imagens: [],
      }),
    );

    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const iniciarBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    iniciarBtn.click();
    fixture.detectChanges();

    expect(freteService.calcular).toHaveBeenCalledWith({
      cepDestino: '01310-100',
      itens: [{ droneId: 9, quantidade: 1 }],
    });
    expect(fixture.nativeElement.textContent).toContain('Frete Expresso (SEDEX)');

    // Seleciona Expresso
    const expressoRadio = fixture.nativeElement.querySelector(
      'input[aria-label="Frete Expresso (SEDEX)"]',
    ) as HTMLInputElement;
    expressoRadio.click();
    expressoRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // Aplica cupom BEMVINDO10
    cupomService.validar.mockReturnValue(
      of({
        valido: true,
        codigo: 'BEMVINDO10',
        tipoDesconto: 'PERCENTUAL',
        valorDescontoConfigurado: 10,
        subtotalItens: 899,
        valorFreteOriginal: 89.9,
        valorFreteFinal: 89.9,
        valorDesconto: 89.9,
        valorTotal: 899,
        modalidadeFrete: 'EXPRESSO',
        prazoEntregaDias: 3,
        mensagem: 'Cupom BEMVINDO10 aplicado (10% de desconto)',
      }),
    );

    const cupomInput = fixture.nativeElement.querySelector('#cupom-endereco-input') as HTMLInputElement;
    cupomInput.value = 'bemvindo10';
    cupomInput.dispatchEvent(new Event('input'));
    const cupomForm = cupomInput.closest('form') as HTMLFormElement;
    cupomForm.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(cupomService.validar).toHaveBeenCalledWith({
      codigo: 'BEMVINDO10',
      itens: [{ droneId: 9, quantidade: 1 }],
      enderecoId: 21,
      modalidadeFrete: 'EXPRESSO',
    });
    expect(fixture.nativeElement.textContent).toContain('Cupom BEMVINDO10 aplicado');

    // Avança para pagamento e finaliza
    const continuarPagBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent.includes('Continuar para pagamento')) as HTMLButtonElement;
    continuarPagBtn.click();
    fixture.detectChanges();

    const finalizarBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent.includes('Finalizar pedido')) as HTMLButtonElement;
    finalizarBtn.click();
    fixture.detectChanges();

    expect(checkoutApi.finalizar).toHaveBeenCalledWith({
      enderecoId: 21,
      itens: [{ droneId: 9, quantidade: 1 }],
      metodoPagamento: 'PIX',
      modalidadeFrete: 'EXPRESSO',
      codigoCupom: 'BEMVINDO10',
    });
    expect(fixture.nativeElement.querySelector('.pix-qr-box')).toBeTruthy();
  });

  it('displays inline error when coupon validation fails', () => {
    const carrinhoService = TestBed.inject(CarrinhoService);
    carrinhoService.adicionar(
      Object.assign(new Drone(), {
        id: 9,
        nome: 'Ryze Tello',
        preco: 899,
        quantidadeDisponivel: 5,
        imagens: [],
      }),
    );
    cupomService.validar.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { detail: 'Cupom não encontrado' },
          }),
      ),
    );

    const fixture = TestBed.createComponent(Carrinho);
    fixture.detectChanges();

    const iniciarBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent.includes('Continuar para finalizar')) as HTMLButtonElement;
    iniciarBtn.click();
    fixture.detectChanges();

    const cupomInput = fixture.nativeElement.querySelector('#cupom-endereco-input') as HTMLInputElement;
    cupomInput.value = 'INVALIDO';
    cupomInput.dispatchEvent(new Event('input'));
    (cupomInput.closest('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Cupom não encontrado');
  });
});
