import { describe, expect, it } from 'vitest';
import {
  DIMENSAO_MAXIMA_SAIDA,
  MIN_FRACAO_RECORTE,
  calcularDimensoesSaida,
  calcularRecorteInicial,
  gerarNomeArquivoRecortado,
  moverRecorte,
  obterRazaoProporcao,
  redimensionarRecorte,
  resolverTipoSaida,
} from './imagem-crop.utils';

describe('imagem-crop.utils', () => {
  it('retorna razões esperadas para cada preset de recorte', () => {
    expect(obterRazaoProporcao('4:3')).toBeCloseTo(4 / 3);
    expect(obterRazaoProporcao('1:1')).toBe(1);
    expect(obterRazaoProporcao('16:9')).toBeCloseTo(16 / 9);
    expect(obterRazaoProporcao('livre')).toBeNull();
  });

  it('calcula recorte inicial centralizado mantendo a proporção alvo', () => {
    // Imagem 1600x900 (16:9) recortada em 4:3 -> ocupa 100% da altura e 75% da largura centralizada
    const recorteWidePara43 = calcularRecorteInicial(1600, 900, '4:3');
    expect(recorteWidePara43.altura).toBe(1);
    expect(recorteWidePara43.largura).toBeCloseTo(0.75);
    expect(recorteWidePara43.x).toBeCloseTo(0.125);
    expect(recorteWidePara43.y).toBe(0);

    // Imagem 1000x1000 (1:1) recortada em 16:9 -> ocupa 100% da largura e altura proporcional centralizada
    const recorteQuadradoPara169 = calcularRecorteInicial(1000, 1000, '16:9');
    expect(recorteQuadradoPara169.largura).toBe(1);
    expect(recorteQuadradoPara169.altura).toBeCloseTo(9 / 16);
    expect(recorteQuadradoPara169.x).toBe(0);
    expect(recorteQuadradoPara169.y).toBeCloseTo((1 - 9 / 16) / 2);

    expect(calcularRecorteInicial(1200, 800, 'livre')).toEqual({
      x: 0,
      y: 0,
      largura: 1,
      altura: 1,
    });
  });

  it('move a seleção respeitando estritamente os limites [0, 1]', () => {
    const base = { x: 0.2, y: 0.3, largura: 0.5, altura: 0.4 };

    expect(moverRecorte(base, 0.1, -0.1)).toEqual({
      x: 0.30000000000000004,
      y: 0.19999999999999998,
      largura: 0.5,
      altura: 0.4,
    });

    const clampSuperior = moverRecorte(base, 1, 1);
    expect(clampSuperior.x).toBeCloseTo(0.5);
    expect(clampSuperior.y).toBeCloseTo(0.6);

    const clampInferior = moverRecorte(base, -1, -1);
    expect(clampInferior.x).toBe(0);
    expect(clampInferior.y).toBe(0);
  });

  it('redimensiona mantendo vértice oposto fixo no modo livre e respeita fração mínima', () => {
    const inicial = { x: 0.2, y: 0.2, largura: 0.5, altura: 0.5 };

    // Puxando canto inferior direito (se) -> ancora (0.2, 0.2) fixa
    const aumentado = redimensionarRecorte(inicial, 'se', 0.9, 0.85, 1000, 1000, 'livre');
    expect(aumentado.x).toBeCloseTo(0.2);
    expect(aumentado.y).toBeCloseTo(0.2);
    expect(aumentado.largura).toBeCloseTo(0.7);
    expect(aumentado.altura).toBeCloseTo(0.65);

    // Tentativa de colapsar além do mínimo pela alça nw -> ancora (0.7, 0.7) fixa
    const minimo = redimensionarRecorte(inicial, 'nw', 0.69, 0.69, 1000, 1000, 'livre');
    expect(minimo.largura).toBeCloseTo(MIN_FRACAO_RECORTE);
    expect(minimo.altura).toBeCloseTo(MIN_FRACAO_RECORTE);
    expect(minimo.x + minimo.largura).toBeCloseTo(0.7);
    expect(minimo.y + minimo.altura).toBeCloseTo(0.7);
  });

  it('redimensiona travando a proporção 4:3 em imagem não quadrada', () => {
    const inicial = { x: 0.1, y: 0.1, largura: 0.6, altura: 0.6 };
    const redimensionado = redimensionarRecorte(inicial, 'se', 0.8, 0.9, 1600, 900, '4:3');

    const larguraPx = 1600 * redimensionado.largura;
    const alturaPx = 900 * redimensionado.altura;
    expect(larguraPx / alturaPx).toBeCloseTo(4 / 3, 4);
    expect(redimensionado.x).toBeCloseTo(0.1);
    expect(redimensionado.y).toBeCloseTo(0.1);
    expect(redimensionado.x + redimensionado.largura).toBeLessThanOrEqual(1);
    expect(redimensionado.y + redimensionado.altura).toBeLessThanOrEqual(1);
  });

  it('calcula dimensões de saída com teto de 2048 px sem distorcer proporção', () => {
    expect(
      calcularDimensoesSaida(1200, 900, { x: 0, y: 0, largura: 0.5, altura: 0.5 }),
    ).toEqual({ largura: 600, altura: 450 });

    const reduzida = calcularDimensoesSaida(4000, 3000, { x: 0, y: 0, largura: 1, altura: 1 });
    expect(reduzida).toEqual({ largura: DIMENSAO_MAXIMA_SAIDA, altura: 1536 });
  });

  it('resolve tipo de saída e gera nome de arquivo com extensão compatível', () => {
    expect(resolverTipoSaida('image/jpeg')).toBe('image/jpeg');
    expect(resolverTipoSaida('image/webp')).toBe('image/webp');
    expect(resolverTipoSaida('image/png')).toBe('image/png');
    expect(resolverTipoSaida('image/gif')).toBe('image/png');

    expect(gerarNomeArquivoRecortado('drone.principal.jpeg', 'image/webp')).toBe('drone.principal.webp');
    expect(gerarNomeArquivoRecortado('animado.gif', 'image/png')).toBe('animado.png');
    expect(gerarNomeArquivoRecortado('foto', 'image/jpeg')).toBe('foto.jpg');
  });
});
