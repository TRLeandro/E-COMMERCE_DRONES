import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DroneLojaPreviewComponent, PreviewLojaImagem } from './drone-loja-preview';

describe('DroneLojaPreviewComponent', () => {
  let fixture: ComponentFixture<DroneLojaPreviewComponent>;
  let component: DroneLojaPreviewComponent;

  const imagensMock: PreviewLojaImagem[] = [
    {
      chave: 'salva-1',
      url: 'http://localhost:8080/drones/imagens/1/arquivo',
      alt: 'Foto salva',
      principal: false,
      nova: false,
    },
    {
      chave: 'nova-1',
      url: 'blob:http://localhost/nova-capa',
      alt: 'Nova capa pendente',
      principal: true,
      nova: true,
      nomeArquivo: 'air3s-capa.webp',
      tamanhoBytes: 120 * 1024,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DroneLojaPreviewComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DroneLojaPreviewComponent);
    component = fixture.componentInstance;
  });

  it('exibe estado vazio sem fotos e reflete em tempo real os dados do formulário no card do catálogo', () => {
    fixture.componentRef.setInput('nome', 'Skyline Falcon X');
    fixture.componentRef.setInput('marcaNome', 'DJI');
    fixture.componentRef.setInput('modeloNome', 'Air 3S');
    fixture.componentRef.setInput('preco', 9500);
    fixture.componentRef.setInput('quantidadeDisponivel', 3);
    fixture.componentRef.setInput('tempoVooPratico', 45);
    fixture.componentRef.setInput('alcanceTransmissao', 20000);
    fixture.componentRef.setInput('ativa', false);
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Anexe uma foto para visualizar a capa na loja');
    expect(texto).toContain('Skyline Falcon X');
    expect(texto).toContain('DJI');
    expect(texto).toContain('Air 3S');
    expect(texto).toContain('45 min');
    expect(texto).toContain('20 km');
    expect(texto).toContain('Adicionar ao carrinho');
    expect(texto).toContain('Inativo na loja');

    fixture.componentRef.setInput('quantidadeDisponivel', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Esgotado');
  });

  it('destaca a foto principal no card e permite alternar entre miniaturas na aba Página do produto', () => {
    fixture.componentRef.setInput('nome', 'Mavic 4 Pro');
    fixture.componentRef.setInput('marcaNome', 'DJI');
    fixture.componentRef.setInput('preco', 15000);
    fixture.componentRef.setInput('precoPromocional', 12000);
    fixture.componentRef.setInput('percentualDesconto', 20);
    fixture.componentRef.setInput('quantidadeDisponivel', 5);
    fixture.componentRef.setInput('pesoDecolagem', 900);
    fixture.componentRef.setInput('possuiGPS', true);
    fixture.componentRef.setInput('imagens', imagensMock);
    fixture.detectChanges();

    const capaImg = fixture.nativeElement.querySelector('article img') as HTMLImageElement;
    expect(capaImg.src).toContain('blob:http://localhost/nova-capa');
    expect(fixture.nativeElement.textContent).toContain('Capa do catálogo');
    expect(fixture.nativeElement.textContent).toContain('-20%');

    const abaDetalhes = fixture.nativeElement.querySelector('#tab-form-previa-detalhes') as HTMLButtonElement;
    abaDetalhes.click();
    fixture.detectChanges();

    expect(component.modoPrevia()).toBe('detalhes');
    expect(fixture.nativeElement.textContent).toContain('Foto pendente de envio');
    expect(fixture.nativeElement.textContent).toContain('Galeria simulada com 2 fotos.');
    expect(fixture.nativeElement.textContent).toContain('900 g');
    expect(fixture.nativeElement.textContent).toContain('GPS');

    const miniaturas = fixture.nativeElement.querySelectorAll(
      '#panel-form-previa-detalhes [role="group"] button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(miniaturas.length).toBe(2);

    // Miniatura 0 é a capa ('nova-1'); miniatura 1 é a salva ('salva-1')
    miniaturas[1].click();
    fixture.detectChanges();

    const imagemDetalhe = fixture.nativeElement.querySelector('#panel-form-previa-detalhes img') as HTMLImageElement;
    expect(imagemDetalhe.src).toContain('/drones/imagens/1/arquivo');
    expect(fixture.nativeElement.textContent).toContain('Foto salva na loja');
  });
});
