import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Inject,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  AlcaRecorte,
  ProporcaoRecorte,
  RecorteNormalizado,
  TAMANHO_MAXIMO_BYTES,
  calcularDimensoesSaida,
  calcularRecorteInicial,
  gerarNomeArquivoRecortado,
  moverRecorte,
  redimensionarRecorte,
  resolverTipoSaida,
} from './imagem-crop.utils';

export interface DroneImagemCropDialogData {
  arquivo: File;
  nomeDrone?: string;
  proporcaoInicial?: ProporcaoRecorte;
}

export interface ResultadoRecorteImagem {
  arquivo: File;
  largura: number;
  altura: number;
}

interface EstadoInteracao {
  tipo: 'mover' | 'redimensionar';
  alca?: AlcaRecorte;
  inicioPtrX: number;
  inicioPtrY: number;
  recorteInicial: RecorteNormalizado;
}

export const PROPORCOES_RECORTE: readonly {
  valor: ProporcaoRecorte;
  rotulo: string;
}[] = [
  { valor: '4:3', rotulo: '4:3 (Loja)' },
  { valor: '1:1', rotulo: '1:1 (Quadrado)' },
  { valor: '16:9', rotulo: '16:9 (Widescreen)' },
  { valor: 'livre', rotulo: 'Livre' },
];

@Component({
  selector: 'app-drone-imagem-crop-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, MatDialogModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './drone-imagem-crop-dialog.html',
})
export class DroneImagemCropDialogComponent implements OnInit, OnDestroy {
  @ViewChild('imagemEl') private imagemEl?: ElementRef<HTMLImageElement>;

  readonly opcoesProporcao = PROPORCOES_RECORTE;

  readonly proporcao = signal<ProporcaoRecorte>('1:1');
  readonly recorte = signal<RecorteNormalizado>({ x: 0, y: 0, largura: 1, altura: 1 });
  readonly imagemUrl = signal<string | null>(null);
  readonly dimensoesImagem = signal<{ largura: number; altura: number } | null>(null);
  readonly carregando = signal<boolean>(true);
  readonly processando = signal<boolean>(false);
  readonly rotacao = signal<number>(0);
  readonly mensagemErro = signal<string>('');

  readonly dimensoesSaida = computed(() => {
    const dim = this.dimensoesImagem();
    if (!dim) {
      return null;
    }
    return calcularDimensoesSaida(dim.largura, dim.altura, this.recorte());
  });

  private arquivoAtual: File;
  private readonly urlsGeradas: string[] = [];
  private interacaoAtiva: EstadoInteracao | null = null;

  constructor(
    @Inject(MAT_DIALOG_DATA) readonly data: DroneImagemCropDialogData,
    private readonly dialogRef: MatDialogRef<DroneImagemCropDialogComponent, ResultadoRecorteImagem>,
  ) {
    this.arquivoAtual = data.arquivo;
    this.proporcao.set(data.proporcaoInicial ?? '1:1');
  }

  ngOnInit(): void {
    this.carregarArquivoNaTela(this.data.arquivo);
  }

  ngOnDestroy(): void {
    for (const url of this.urlsGeradas) {
      this.revogarUrl(url);
    }
    this.urlsGeradas.length = 0;
  }

  aoCarregarImagem(evento: Event): void {
    const img = evento.target as HTMLImageElement | null;
    if (!img) {
      return;
    }

    const largura = img.naturalWidth > 0 ? img.naturalWidth : img.width || 800;
    const altura = img.naturalHeight > 0 ? img.naturalHeight : img.height || 600;

    this.dimensoesImagem.set({ largura, altura });
    this.recorte.set(calcularRecorteInicial(largura, altura, this.proporcao()));
    this.carregando.set(false);
    this.mensagemErro.set('');
  }

  aoFalharImagem(): void {
    this.carregando.set(false);
    this.mensagemErro.set('Não foi possível carregar a imagem para recorte.');
  }

  selecionarProporcao(novaProporcao: ProporcaoRecorte): void {
    this.proporcao.set(novaProporcao);
    const dim = this.dimensoesImagem();
    if (dim) {
      this.recorte.set(calcularRecorteInicial(dim.largura, dim.altura, novaProporcao));
    }
  }

  redefinirRecorte(): void {
    this.rotacao.set(0);
    this.mensagemErro.set('');
    if (this.arquivoAtual !== this.data.arquivo) {
      this.carregarArquivoNaTela(this.data.arquivo);
      return;
    }

    const dim = this.dimensoesImagem();
    if (dim) {
      this.recorte.set(calcularRecorteInicial(dim.largura, dim.altura, this.proporcao()));
    }
  }

  girarImagem(graus: -90 | 90): void {
    const img = this.imagemEl?.nativeElement;
    const dim = this.dimensoesImagem();
    if (!img || !dim || this.processando()) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = dim.altura;
    canvas.height = dim.largura;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.mensagemErro.set('Seu navegador não oferece suporte ao recorte de imagem via Canvas.');
      return;
    }

    this.processando.set(true);
    this.mensagemErro.set('');

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((graus * Math.PI) / 180);
    ctx.drawImage(img, -dim.largura / 2, -dim.altura / 2, dim.largura, dim.altura);
    ctx.restore();

    const tipoSaida = resolverTipoSaida(this.arquivoAtual.type);
    this.exportarCanvasParaBlob(canvas, tipoSaida, 0.92, (blob) => {
      this.processando.set(false);
      if (!blob) {
        this.mensagemErro.set('Não foi possível girar a imagem.');
        return;
      }

      const arquivoGirado = new File(
        [blob],
        gerarNomeArquivoRecortado(this.data.arquivo.name, blob.type || tipoSaida),
        { type: blob.type || tipoSaida },
      );
      this.rotacao.update((atual) => (atual + graus + 360) % 360);
      this.carregarArquivoNaTela(arquivoGirado);
    });
  }

  iniciarArraste(evento: PointerEvent): void {
    if (this.carregando() || this.processando()) {
      return;
    }
    const ponto = this.converterPonteiroParaNormalizado(evento);
    if (!ponto) {
      return;
    }

    evento.preventDefault();
    evento.stopPropagation();
    this.capturarPonteiro(evento);
    this.interacaoAtiva = {
      tipo: 'mover',
      inicioPtrX: ponto.x,
      inicioPtrY: ponto.y,
      recorteInicial: this.recorte(),
    };
  }

  iniciarRedimensionamento(alca: AlcaRecorte, evento: PointerEvent): void {
    if (this.carregando() || this.processando()) {
      return;
    }
    const ponto = this.converterPonteiroParaNormalizado(evento);
    if (!ponto) {
      return;
    }

    evento.preventDefault();
    evento.stopPropagation();
    this.capturarPonteiro(evento);
    this.interacaoAtiva = {
      tipo: 'redimensionar',
      alca,
      inicioPtrX: ponto.x,
      inicioPtrY: ponto.y,
      recorteInicial: this.recorte(),
    };
  }

  aoMoverPonteiro(evento: PointerEvent): void {
    const interacao = this.interacaoAtiva;
    const dim = this.dimensoesImagem();
    if (!interacao || !dim) {
      return;
    }

    const ponto = this.converterPonteiroParaNormalizado(evento);
    if (!ponto) {
      return;
    }

    if (interacao.tipo === 'mover') {
      this.recorte.set(
        moverRecorte(
          interacao.recorteInicial,
          ponto.x - interacao.inicioPtrX,
          ponto.y - interacao.inicioPtrY,
        ),
      );
      return;
    }

    if (interacao.alca) {
      this.recorte.set(
        redimensionarRecorte(
          interacao.recorteInicial,
          interacao.alca,
          ponto.x,
          ponto.y,
          dim.largura,
          dim.altura,
          this.proporcao(),
        ),
      );
    }
  }

  finalizarInteracaoPonteiro(): void {
    this.interacaoAtiva = null;
  }

  aplicarRecorte(): void {
    const img = this.imagemEl?.nativeElement;
    const dim = this.dimensoesImagem();
    const saida = this.dimensoesSaida();
    if (!img || !dim || !saida || this.processando() || this.carregando()) {
      return;
    }

    const recorteAtual = this.recorte();
    const sx = Math.max(0, Math.round(dim.largura * recorteAtual.x));
    const sy = Math.max(0, Math.round(dim.altura * recorteAtual.y));
    const sw = Math.max(1, Math.min(dim.largura - sx, Math.round(dim.largura * recorteAtual.largura)));
    const sh = Math.max(1, Math.min(dim.altura - sy, Math.round(dim.altura * recorteAtual.altura)));

    const canvas = document.createElement('canvas');
    canvas.width = saida.largura;
    canvas.height = saida.altura;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.mensagemErro.set('Não foi possível inicializar a ferramenta de recorte.');
      return;
    }

    this.processando.set(true);
    this.mensagemErro.set('');

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, saida.largura, saida.altura);

    const tipoSaida = resolverTipoSaida(this.arquivoAtual.type);
    this.exportarCanvasParaBlob(canvas, tipoSaida, 0.92, (blob) => {
      if (!blob) {
        this.processando.set(false);
        this.mensagemErro.set('Não foi possível gerar a imagem recortada.');
        return;
      }

      if (blob.size > TAMANHO_MAXIMO_BYTES) {
        this.exportarCanvasParaBlob(canvas, 'image/jpeg', 0.85, (blobComprimido) => {
          this.concluirExportacao(blobComprimido ?? blob, 'image/jpeg', saida);
        });
        return;
      }

      this.concluirExportacao(blob, tipoSaida, saida);
    });
  }

  cancelar(): void {
    this.dialogRef.close();
  }

  private concluirExportacao(
    blob: Blob,
    tipoFallback: string,
    saida: { largura: number; altura: number },
  ): void {
    this.processando.set(false);
    if (blob.size > TAMANHO_MAXIMO_BYTES) {
      this.mensagemErro.set('A imagem recortada ainda excede 8 MB. Tente uma área menor.');
      return;
    }

    const mime = blob.type || tipoFallback;
    const arquivoRecortado = new File(
      [blob],
      gerarNomeArquivoRecortado(this.data.arquivo.name, mime),
      { type: mime },
    );

    this.dialogRef.close({
      arquivo: arquivoRecortado,
      largura: saida.largura,
      altura: saida.altura,
    });
  }

  private carregarArquivoNaTela(arquivo: File): void {
    this.arquivoAtual = arquivo;
    this.carregando.set(true);
    this.dimensoesImagem.set(null);
    this.mensagemErro.set('');

    const url = this.criarUrl(arquivo);
    if (!url) {
      this.carregando.set(false);
      this.mensagemErro.set('Não foi possível gerar a prévia local para recorte.');
      return;
    }

    this.urlsGeradas.push(url);
    this.imagemUrl.set(url);
  }

  private exportarCanvasParaBlob(
    canvas: HTMLCanvasElement,
    tipo: string,
    qualidade: number,
    aoConcluir: (blob: Blob | null) => void,
  ): void {
    if (typeof canvas.toBlob !== 'function') {
      aoConcluir(null);
      return;
    }

    try {
      canvas.toBlob((blob) => aoConcluir(blob), tipo, qualidade);
    } catch {
      aoConcluir(null);
    }
  }

  private converterPonteiroParaNormalizado(evento: PointerEvent): { x: number; y: number } | null {
    const ret = this.imagemEl?.nativeElement.getBoundingClientRect();
    if (!ret || ret.width <= 0 || ret.height <= 0) {
      return null;
    }
    return {
      x: (evento.clientX - ret.left) / ret.width,
      y: (evento.clientY - ret.top) / ret.height,
    };
  }

  private capturarPonteiro(evento: PointerEvent): void {
    const alvo = evento.target as HTMLElement | null;
    if (alvo && typeof alvo.setPointerCapture === 'function') {
      try {
        alvo.setPointerCapture(evento.pointerId);
      } catch {
        // JSDOM ou ponteiros sintéticos podem não aceitar captura explícita.
      }
    }
  }

  private criarUrl(arquivo: File): string | null {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(arquivo);
    }
    return null;
  }

  private revogarUrl(url: string): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}
