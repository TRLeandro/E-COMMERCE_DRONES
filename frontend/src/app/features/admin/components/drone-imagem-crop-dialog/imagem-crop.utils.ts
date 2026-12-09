export type ProporcaoRecorte = '4:3' | '1:1' | '16:9' | 'livre';
export type AlcaRecorte = 'nw' | 'ne' | 'sw' | 'se';

export interface RecorteNormalizado {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export const MIN_FRACAO_RECORTE = 0.1;
export const DIMENSAO_MAXIMA_SAIDA = 2048;
export const TAMANHO_MAXIMO_BYTES = 8 * 1024 * 1024;

function clamp(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

/** Retorna a razão largura/altura para o preset informado, ou null no modo livre. */
export function obterRazaoProporcao(proporcao: ProporcaoRecorte): number | null {
  switch (proporcao) {
    case '4:3':
      return 4 / 3;
    case '1:1':
      return 1;
    case '16:9':
      return 16 / 9;
    case 'livre':
      return null;
  }
}

/** Calcula o maior recorte centralizado que respeita a proporção escolhida dentro da imagem. */
export function calcularRecorteInicial(
  imgW: number,
  imgH: number,
  proporcao: ProporcaoRecorte,
): RecorteNormalizado {
  const razao = obterRazaoProporcao(proporcao);
  if (imgW <= 0 || imgH <= 0 || razao === null) {
    return { x: 0, y: 0, largura: 1, altura: 1 };
  }

  const razaoImagem = imgW / imgH;
  if (razaoImagem >= razao) {
    const largura = clamp((imgH * razao) / imgW, MIN_FRACAO_RECORTE, 1);
    return {
      x: (1 - largura) / 2,
      y: 0,
      largura,
      altura: 1,
    };
  }

  const altura = clamp((imgW / razao) / imgH, MIN_FRACAO_RECORTE, 1);
  return {
    x: 0,
    y: (1 - altura) / 2,
    largura: 1,
    altura,
  };
}

/** Move a caixa de recorte mantendo-a integralmente dentro dos limites normalizados [0, 1]. */
export function moverRecorte(
  recorte: RecorteNormalizado,
  deltaX: number,
  deltaY: number,
): RecorteNormalizado {
  const maxX = Math.max(0, 1 - recorte.largura);
  const maxY = Math.max(0, 1 - recorte.altura);
  return {
    ...recorte,
    x: clamp(recorte.x + deltaX, 0, maxX),
    y: clamp(recorte.y + deltaY, 0, maxY),
  };
}

/** Redimensiona o recorte mantendo o vértice oposto fixo e opcionalmente travando a proporção. */
export function redimensionarRecorte(
  recorteInicial: RecorteNormalizado,
  alca: AlcaRecorte,
  ptrX: number,
  ptrY: number,
  imgW: number,
  imgH: number,
  proporcao: ProporcaoRecorte,
): RecorteNormalizado {
  const ptrXClamp = clamp(ptrX, 0, 1);
  const ptrYClamp = clamp(ptrY, 0, 1);

  const ladoEsquerdo = alca === 'nw' || alca === 'sw';
  const ladoSuperior = alca === 'nw' || alca === 'ne';

  const ancoraX = ladoEsquerdo ? recorteInicial.x + recorteInicial.largura : recorteInicial.x;
  const ancoraY = ladoSuperior ? recorteInicial.y + recorteInicial.altura : recorteInicial.y;

  const maxLargura = ladoEsquerdo ? ancoraX : 1 - ancoraX;
  const maxAltura = ladoSuperior ? ancoraY : 1 - ancoraY;

  const deltaX = ladoEsquerdo ? ancoraX - ptrXClamp : ptrXClamp - ancoraX;
  const deltaY = ladoSuperior ? ancoraY - ptrYClamp : ptrYClamp - ancoraY;

  const razao = obterRazaoProporcao(proporcao);

  let largura: number;
  let altura: number;

  if (razao === null || imgW <= 0 || imgH <= 0) {
    const minW = Math.min(MIN_FRACAO_RECORTE, maxLargura);
    const minH = Math.min(MIN_FRACAO_RECORTE, maxAltura);
    largura = clamp(deltaX, minW, maxLargura);
    altura = clamp(deltaY, minH, maxAltura);
  } else {
    // Em coordenadas normalizadas: alturaNorm = larguraNorm * fator, onde fator = (imgW / imgH) / razao
    const fator = imgW / imgH / razao;
    const limiteLargura = Math.min(maxLargura, maxAltura / fator);
    const minLarguraDesejado = Math.max(MIN_FRACAO_RECORTE, MIN_FRACAO_RECORTE / fator);
    const minLargura = Math.min(minLarguraDesejado, limiteLargura);

    const candidato = Math.max(deltaX, deltaY / fator);
    largura = clamp(candidato, minLargura, limiteLargura);
    altura = clamp(largura * fator, 0, maxAltura);
  }

  return {
    x: ladoEsquerdo ? ancoraX - largura : ancoraX,
    y: ladoSuperior ? ancoraY - altura : ancoraY,
    largura,
    altura,
  };
}

/** Calcula dimensões finais em pixels respeitando teto máximo sem distorcer o recorte. */
export function calcularDimensoesSaida(
  imgW: number,
  imgH: number,
  recorte: RecorteNormalizado,
  maxAresta = DIMENSAO_MAXIMA_SAIDA,
): { largura: number; altura: number } {
  if (imgW <= 0 || imgH <= 0) {
    return { largura: 1, altura: 1 };
  }

  const brutoW = Math.max(1, Math.round(imgW * recorte.largura));
  const brutoH = Math.max(1, Math.round(imgH * recorte.altura));
  const maior = Math.max(brutoW, brutoH);

  if (maior <= maxAresta) {
    return { largura: brutoW, altura: brutoH };
  }

  const escala = maxAresta / maior;
  return {
    largura: Math.max(1, Math.round(brutoW * escala)),
    altura: Math.max(1, Math.round(brutoH * escala)),
  };
}

/** Mantém JPEG/PNG/WebP quando compatíveis e converte GIF/outros para PNG estático. */
export function resolverTipoSaida(tipoOriginal: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  switch (tipoOriginal) {
    case 'image/jpeg':
    case 'image/jpg':
      return 'image/jpeg';
    case 'image/webp':
      return 'image/webp';
    default:
      return 'image/png';
  }
}

/** Gera nome de arquivo consistente com o MIME type exportado após o recorte. */
export function gerarNomeArquivoRecortado(nomeOriginal: string, tipoSaida: string): string {
  const extensao =
    tipoSaida === 'image/jpeg' ? 'jpg' : tipoSaida === 'image/webp' ? 'webp' : 'png';
  const nomeLimpo = (nomeOriginal || 'imagem').trim();
  const base = nomeLimpo.replace(/\.[^.]+$/, '') || 'imagem';
  return `${base}.${extensao}`;
}
