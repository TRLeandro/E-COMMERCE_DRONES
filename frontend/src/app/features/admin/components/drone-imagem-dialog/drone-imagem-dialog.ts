import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, Inject, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Drone, DroneImagem } from '../../../../core/models/drone/Drone';
import { DroneService } from '../../../../core/services/DroneService';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import {
  DroneImagemCropDialogComponent,
  DroneImagemCropDialogData,
  ResultadoRecorteImagem,
} from '../drone-imagem-crop-dialog/drone-imagem-crop-dialog';
import {
  formatarAlcance,
  formatarNumero,
  formatarPreco,
  possuiPromocaoVigente,
  precoEfetivoDrone,
} from '../../../../shared/utils/drone-formatters';

const TAMANHO_MAXIMO_IMAGEM = 8 * 1024 * 1024;
const TIPOS_DE_IMAGEM = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAXIMO_DE_IMAGENS = 5;

export type ModoPreviaLoja = 'catalogo' | 'detalhes';

export interface MiniaturaPrevia {
  id: number | 'nova';
  url: string;
  alt: string;
  principal: boolean;
  nova: boolean;
}

@Component({
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  selector: 'app-drone-imagem-dialog',
  styleUrl: './drone-imagem-dialog.css',
  templateUrl: './drone-imagem-dialog.html',
})
export class DroneImagemDialog implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);

  readonly formatarPreco = formatarPreco;
  readonly formatarNumero = formatarNumero;
  readonly formatarAlcance = formatarAlcance;
  readonly possuiPromocaoVigente = possuiPromocaoVigente;
  readonly precoEfetivoDrone = precoEfetivoDrone;

  droneAtual: Drone;
  imagens: DroneImagem[] = [];
  arquivoSelecionado: File | null = null;
  previewUrl: string | null = null;
  previewDimensoes: { largura: number; altura: number } | null = null;
  modoPrevia: ModoPreviaLoja = 'catalogo';
  miniaturaSelecionadaId: number | 'nova' = 'nova';
  arrastandoArquivo = false;
  recortando = false;
  carregando = true;
  enviando = false;
  imagemExcluindoId: number | null = null;
  principal = false;
  mensagemErro = '';
  mensagemSucesso = '';

  constructor(
    @Inject(MAT_DIALOG_DATA) readonly drone: Drone,
    private readonly droneService: DroneService,
    private readonly dialog: MatDialog,
    private readonly dialogRef: MatDialogRef<DroneImagemDialog>,
    private readonly changeDetector: ChangeDetectorRef,
  ) {
    this.droneAtual = { ...drone };
  }

  ngOnInit(): void {
    this.carregarImagens();
  }

  ngOnDestroy(): void {
    this.revogarPreviewUrl();
  }

  get miniaturasPrevia(): MiniaturaPrevia[] {
    const salvas: MiniaturaPrevia[] = [...this.imagens]
      .sort((a, b) => a.ordem - b.ordem)
      .map((imagem, indice) => ({
        id: imagem.id,
        url: this.obterUrlImagem(imagem),
        alt: `${this.droneAtual.nome} - foto salva ${indice + 1}`,
        principal: imagem.principal && !this.principal,
        nova: false,
      }));

    if (!this.previewUrl) {
      return salvas;
    }

    const novaMiniatura: MiniaturaPrevia = {
      id: 'nova',
      url: this.previewUrl,
      alt: `${this.droneAtual.nome} - prévia da nova imagem`,
      principal: this.principal,
      nova: true,
    };

    return this.principal ? [novaMiniatura, ...salvas] : [...salvas, novaMiniatura];
  }

  get miniaturaAtivaPrevia(): MiniaturaPrevia | null {
    const itens = this.miniaturasPrevia;
    return (
      itens.find((item) => item.id === this.miniaturaSelecionadaId) ??
      itens.find((item) => item.nova) ??
      itens[0] ??
      null
    );
  }

  get possuiImagemPrincipalSalva(): boolean {
    return this.imagens.some((imagem) => imagem.principal);
  }

  get tamanhoArquivoFormatado(): string {
    const bytes = this.arquivoSelecionado?.size ?? 0;
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  carregarImagens(): void {
    this.carregando = true;
    this.changeDetector.markForCheck();
    this.droneService
      .findById(this.drone.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (droneAtualizado) => {
          this.droneAtual = { ...this.droneAtual, ...droneAtualizado };
          this.imagens = droneAtualizado.imagens ?? [];
          if (!this.arquivoSelecionado) {
            this.principal = this.imagens.length === 0;
          }
          this.carregando = false;
          this.changeDetector.markForCheck();
        },
        error: (error) => {
          console.error('Erro ao carregar imagens do drone:', error);
          this.mensagemErro = 'Não foi possível carregar as imagens do drone.';
          this.carregando = false;
          this.changeDetector.markForCheck();
        },
      });
  }

  selecionarArquivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const arquivo = input.files?.[0] ?? null;
    this.processarArquivo(arquivo);
    input.value = '';
  }

  aoArrastarSobre(event: DragEvent): void {
    if (this.imagens.length >= MAXIMO_DE_IMAGENS || this.enviando || this.recortando) {
      return;
    }
    event.preventDefault();
    if (!this.arrastandoArquivo) {
      this.arrastandoArquivo = true;
      this.changeDetector.markForCheck();
    }
  }

  aoSairArraste(event: DragEvent): void {
    event.preventDefault();
    if (this.arrastandoArquivo) {
      this.arrastandoArquivo = false;
      this.changeDetector.markForCheck();
    }
  }

  aoSoltarArquivo(event: DragEvent): void {
    event.preventDefault();
    this.arrastandoArquivo = false;
    if (this.imagens.length >= MAXIMO_DE_IMAGENS || this.enviando || this.recortando) {
      this.changeDetector.markForCheck();
      return;
    }
    const arquivo = event.dataTransfer?.files?.[0] ?? null;
    this.processarArquivo(arquivo);
  }

  descartarPrevia(): void {
    this.limparSelecao();
    this.mensagemErro = '';
    this.changeDetector.markForCheck();
  }

  abrirRecorteImagem(): void {
    if (!this.arquivoSelecionado || this.enviando || this.recortando) {
      return;
    }

    this.abrirEditorRecorte(this.arquivoSelecionado);
  }

  alternarModoPrevia(modo: ModoPreviaLoja): void {
    this.modoPrevia = modo;
    if (modo === 'detalhes' && this.previewUrl) {
      this.miniaturaSelecionadaId = 'nova';
    }
    this.changeDetector.markForCheck();
  }

  alterarPrincipal(valor: boolean): void {
    this.principal = valor;
    this.changeDetector.markForCheck();
  }

  selecionarMiniaturaPrevia(id: number | 'nova'): void {
    this.miniaturaSelecionadaId = id;
    this.changeDetector.markForCheck();
  }

  aoCarregarImagemPrevia(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.previewDimensoes = {
        largura: img.naturalWidth,
        altura: img.naturalHeight,
      };
      this.changeDetector.markForCheck();
    }
  }

  enviarImagem(): void {
    if (
      !this.arquivoSelecionado ||
      this.enviando ||
      this.recortando ||
      this.imagens.length >= MAXIMO_DE_IMAGENS
    ) {
      return;
    }

    const ordem = Math.max(-1, ...this.imagens.map((imagem) => imagem.ordem)) + 1;
    this.enviando = true;
    this.mensagemErro = '';
    this.mensagemSucesso = '';
    this.changeDetector.markForCheck();

    this.droneService
      .uploadImagem(this.drone.id, this.arquivoSelecionado, this.principal, ordem)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.limparSelecao();
          this.enviando = false;
          this.principal = false;
          this.mensagemSucesso = 'Imagem salva na loja com sucesso.';
          this.carregarImagens();
        },
        error: (error) => {
          console.error('Erro ao enviar imagem do drone:', error);
          this.mensagemErro =
            error.error?.detail ||
            error.error?.mensagem ||
            error.error?.message ||
            'Não foi possível enviar a imagem. Verifique o formato, o tamanho e o limite de imagens.';
          this.enviando = false;
          this.changeDetector.markForCheck();
        },
      });
  }

  excluirImagem(imagem: DroneImagem): void {
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        titulo: 'Remover imagem',
        mensagem: 'Deseja realmente remover esta imagem do drone?',
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado) => {
        if (!confirmado || this.imagemExcluindoId !== null) {
          return;
        }

        this.imagemExcluindoId = imagem.id;
        this.mensagemErro = '';
        this.mensagemSucesso = '';
        this.changeDetector.markForCheck();
        this.droneService
          .excluirImagem(this.drone.id, imagem.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.imagens = this.imagens.filter((imagemAtual) => imagemAtual.id !== imagem.id);
              if (this.miniaturaSelecionadaId === imagem.id) {
                this.miniaturaSelecionadaId = 'nova';
              }
              if (this.imagens.length === 0) {
                this.principal = true;
              }
              this.imagemExcluindoId = null;
              this.changeDetector.markForCheck();
            },
            error: (error) => {
              console.error('Erro ao excluir imagem do drone:', error);
              this.mensagemErro = 'Não foi possível remover a imagem. Tente novamente.';
              this.imagemExcluindoId = null;
              this.changeDetector.markForCheck();
            },
          });
      });
  }

  obterUrlImagem(imagem: DroneImagem): string {
    return this.droneService.obterUrlImagem(imagem);
  }

  fechar(): void {
    this.dialogRef.close();
  }

  private processarArquivo(arquivo: File | null): void {
    if (this.recortando || this.enviando) {
      return;
    }

    this.mensagemErro = '';
    this.mensagemSucesso = '';
    this.limparSelecao();

    if (!arquivo) {
      this.changeDetector.markForCheck();
      return;
    }

    if (this.imagens.length >= MAXIMO_DE_IMAGENS) {
      this.mensagemErro = 'Este drone já possui o limite de 5 imagens.';
    } else if (!TIPOS_DE_IMAGEM.includes(arquivo.type)) {
      this.mensagemErro = 'Formato inválido. Selecione uma imagem JPEG, PNG, GIF ou WebP.';
    } else if (arquivo.size > TAMANHO_MAXIMO_IMAGEM) {
      this.mensagemErro = 'A imagem deve ter no máximo 8 MB.';
    } else {
      this.abrirEditorRecorte(arquivo);
    }

    this.changeDetector.markForCheck();
  }

  private abrirEditorRecorte(arquivo: File): void {
    this.recortando = true;
    this.changeDetector.markForCheck();

    this.dialog
      .open<DroneImagemCropDialogComponent, DroneImagemCropDialogData, ResultadoRecorteImagem>(
        DroneImagemCropDialogComponent,
        {
          width: 'min(94vw, 820px)',
          maxWidth: '94vw',
          data: {
            arquivo,
            nomeDrone: this.droneAtual.nome,
            proporcaoInicial: '1:1',
          },
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          this.recortando = false;
          if (!resultado?.arquivo) {
            this.changeDetector.markForCheck();
            return;
          }

          const previewUrl = this.criarPreviewUrl(resultado.arquivo);
          if (!previewUrl) {
            this.mensagemErro = 'Não foi possível gerar a prévia da imagem recortada.';
            this.changeDetector.markForCheck();
            return;
          }

          this.revogarPreviewUrl();
          this.arquivoSelecionado = resultado.arquivo;
          this.previewUrl = previewUrl;
          this.previewDimensoes = {
            largura: resultado.largura,
            altura: resultado.altura,
          };
          this.miniaturaSelecionadaId = 'nova';
          this.mensagemErro = '';
          this.mensagemSucesso = '';
          this.changeDetector.markForCheck();
        },
        error: (error) => {
          console.error('Erro ao abrir editor de recorte da imagem:', error);
          this.recortando = false;
          this.mensagemErro = 'Não foi possível abrir o editor de recorte. Tente novamente.';
          this.changeDetector.markForCheck();
        },
      });
  }

  private limparSelecao(): void {
    this.revogarPreviewUrl();
    this.arquivoSelecionado = null;
    this.previewDimensoes = null;
    this.miniaturaSelecionadaId = 'nova';
  }

  private criarPreviewUrl(arquivo: File): string | null {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(arquivo);
    }
    return null;
  }

  private revogarPreviewUrl(): void {
    if (this.previewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this.previewUrl);
    }
    this.previewUrl = null;
  }
}
