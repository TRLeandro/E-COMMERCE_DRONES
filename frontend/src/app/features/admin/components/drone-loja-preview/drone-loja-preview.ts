import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  formatarAlcance,
  formatarNumero,
  formatarPeso,
  formatarPreco,
} from '../../../../shared/utils/drone-formatters';

export type ModoPreviaLoja = 'catalogo' | 'detalhes';

export interface PreviewLojaImagem {
  chave: string;
  url: string;
  alt: string;
  principal: boolean;
  nova: boolean;
  nomeArquivo?: string;
  tamanhoBytes?: number;
}

@Component({
  selector: 'app-drone-loja-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, MatIconModule],
  templateUrl: './drone-loja-preview.html',
})
export class DroneLojaPreviewComponent {
  readonly formatarPreco = formatarPreco;
  readonly formatarNumero = formatarNumero;
  readonly formatarAlcance = formatarAlcance;
  readonly formatarPeso = formatarPeso;

  readonly nome = input<string>('');
  readonly marcaNome = input<string>('');
  readonly modeloNome = input<string>('');
  readonly preco = input<number>(0);
  readonly precoPromocional = input<number | null>(null);
  readonly percentualDesconto = input<number | null>(null);
  readonly quantidadeDisponivel = input<number>(0);
  readonly tempoVooPratico = input<number>(0);
  readonly alcanceTransmissao = input<number>(0);
  readonly pesoDecolagem = input<number>(0);
  readonly possuiGPS = input<boolean>(false);
  readonly comControleRemoto = input<boolean>(false);
  readonly controladoPorAplicativo = input<boolean>(false);
  readonly ativa = input<boolean>(true);
  readonly imagens = input<readonly PreviewLojaImagem[]>([]);

  readonly modoPrevia = signal<ModoPreviaLoja>('catalogo');
  readonly chaveSelecionada = signal<string | null>(null);
  readonly dimensoesPorChave = signal<Record<string, { largura: number; altura: number }>>({});

  readonly imagensOrdenadas = computed<readonly PreviewLojaImagem[]>(() => {
    const lista = [...this.imagens()];
    const indiceCapa = lista.findIndex((item) => item.principal);
    if (indiceCapa <= 0) {
      return lista;
    }
    const [capa] = lista.splice(indiceCapa, 1);
    return [capa, ...lista];
  });

  readonly imagemCapa = computed<PreviewLojaImagem | null>(() => {
    const ordenadas = this.imagensOrdenadas();
    return ordenadas.find((item) => item.principal) ?? ordenadas[0] ?? null;
  });

  readonly imagemDetalheAtiva = computed<PreviewLojaImagem | null>(() => {
    const ordenadas = this.imagensOrdenadas();
    if (ordenadas.length === 0) {
      return null;
    }
    const selecionada = this.chaveSelecionada();
    if (selecionada) {
      const encontrada = ordenadas.find((item) => item.chave === selecionada);
      if (encontrada) {
        return encontrada;
      }
    }
    return this.imagemCapa();
  });

  readonly imagemReferenciaDimensoes = computed<PreviewLojaImagem | null>(() =>
    this.modoPrevia() === 'catalogo' ? this.imagemCapa() : this.imagemDetalheAtiva(),
  );

  readonly dimensoesAtivas = computed<{ largura: number; altura: number } | null>(() => {
    const ativa = this.imagemReferenciaDimensoes();
    if (!ativa) {
      return null;
    }
    return this.dimensoesPorChave()[ativa.chave] ?? null;
  });

  readonly possuiPromocao = computed<boolean>(() => {
    const promo = this.precoPromocional();
    const base = Number(this.preco()) || 0;
    return typeof promo === 'number' && Number.isFinite(promo) && promo > 0 && promo < base;
  });

  readonly precoEfetivo = computed<number>(() => {
    if (this.possuiPromocao()) {
      return this.precoPromocional() as number;
    }
    const base = Number(this.preco());
    return Number.isFinite(base) ? base : 0;
  });

  readonly percentualAutonomia = computed<number>(() => {
    const valor = Number(this.tempoVooPratico()) || 0;
    if (valor <= 0) {
      return 12;
    }
    return Math.min(100, Math.max(12, Math.round((valor / 60) * 100)));
  });

  readonly percentualAlcance = computed<number>(() => {
    const valor = Number(this.alcanceTransmissao()) || 0;
    if (valor <= 0) {
      return 12;
    }
    return Math.min(100, Math.max(12, Math.round((valor / 20000) * 100)));
  });

  alternarModoPrevia(modo: ModoPreviaLoja): void {
    this.modoPrevia.set(modo);
  }

  selecionarMiniatura(chave: string): void {
    this.chaveSelecionada.set(chave);
  }

  aoCarregarImagem(chave: string, evento: Event): void {
    const img = evento.target as HTMLImageElement | null;
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return;
    }
    this.dimensoesPorChave.update((mapa) => ({
      ...mapa,
      [chave]: { largura: img.naturalWidth, altura: img.naturalHeight },
    }));
  }

  formatarTamanho(bytes?: number): string {
    if (!bytes || bytes <= 0) {
      return '';
    }
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
