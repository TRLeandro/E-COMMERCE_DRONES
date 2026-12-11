import { A11yModule } from '@angular/cdk/a11y';
import { Component, ElementRef, HostListener, OnInit, ChangeDetectorRef, DestroyRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Drone } from '../../../../core/models/drone/Drone';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { DroneFiltroParams, DroneService } from '../../../../core/services/DroneService';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MoedaBrlPipe } from '../../../../shared/pipes/moeda-brl.pipe';
import { AdminPageHeader } from '../admin-page-header/admin-page-header';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DroneMarkComponent } from '../../../../shared/components/drone-mark/drone-mark';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { DroneDetalhesDialog } from '../drone-detalhes-dialog/drone-detalhes-dialog';
import { DroneImagemDialog } from '../drone-imagem-dialog/drone-imagem-dialog';

type CampoFiltroDrone = 'nome' | 'marca' | 'modelo' | 'min' | 'max';
type CampoOrdenacaoDrone = 'id' | 'valor' | 'marca';
type DirecaoOrdenacao = 'asc' | 'desc';

@Component({
  imports: [
    A11yModule,
    FormsModule,
    MatTableModule,
    MatInputModule,
    MatFormFieldModule,
    MatChipsModule,
    MatSnackBarModule,
    MatPaginatorModule,
    MatTooltipModule,
    MatProgressBarModule,
    MoedaBrlPipe,
    AdminPageHeader,
    DroneMarkComponent,
    MatButtonModule,
    MatIconModule,
    RouterLink,
    MatDialogModule,
  ],
  selector: 'app-drone-list',
  styleUrl: './drone-list.css',
  templateUrl: './drone-list.html',
})
export class DroneList implements OnInit {
  /** O app roda sem Zone.js: avisa o Angular quando uma resposta assíncrona muda o estado. */
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly filterTriggerBtn = viewChild<ElementRef<HTMLButtonElement>>('filterTriggerBtn');

  displayedColumns: string[] = [
    'id',
    'nome',
    'preco',
    'quantidadeDisponivel',
    'possuiGPS',
    'ativa',
    'acao',
  ];
  dataSource = new MatTableDataSource<Drone>();
  pageIndex = 0;
  pageSize = 10;
  totalItems = 0;

  filtroNome = '';
  filtroMarca = '';
  filtroModelo = '';
  precoMin: number | null = null;
  precoMax: number | null = null;

  nomeAplicado = '';
  marcaAplicada = '';
  modeloAplicado = '';
  precoMinAplicado: number | null = null;
  precoMaxAplicado: number | null = null;

  filtroAtivo = false;
  menuFiltrosAberto = false;
  menuOrdenacaoAberto = false;
  ordenarPor: CampoOrdenacaoDrone = 'id';
  direcaoOrdenacao: DirecaoOrdenacao = 'asc';
  ordenarPorAplicado: CampoOrdenacaoDrone = 'id';
  direcaoAplicada: DirecaoOrdenacao = 'asc';
  carregando = false;
  erroCarregamento = false;

  constructor(
    private droneService: DroneService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private router: Router,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.filtroNome = params['nome'] ? String(params['nome']).trim() : '';
        this.filtroMarca = params['marca'] ? String(params['marca']).trim() : '';
        this.filtroModelo = params['modelo'] ? String(params['modelo']).trim() : '';

        const minParam = params['min'] !== undefined && params['min'] !== '' ? Number(params['min']) : null;
        const maxParam = params['max'] !== undefined && params['max'] !== '' ? Number(params['max']) : null;

        this.precoMin = minParam !== null && !Number.isNaN(minParam) ? minParam : null;
        this.precoMax = maxParam !== null && !Number.isNaN(maxParam) ? maxParam : null;

        const ordenarPorParam = params['ordenarPor'];
        const direcaoParam = params['direcao'];
        this.ordenarPor = ordenarPorParam === 'valor' || ordenarPorParam === 'marca'
          ? ordenarPorParam
          : 'id';
        this.direcaoOrdenacao = direcaoParam === 'desc' ? 'desc' : 'asc';

        this.nomeAplicado = this.filtroNome;
        this.marcaAplicada = this.filtroMarca;
        this.modeloAplicado = this.filtroModelo;
        this.precoMinAplicado = this.precoMin;
        this.precoMaxAplicado = this.precoMax;
        this.ordenarPorAplicado = this.ordenarPor;
        this.direcaoAplicada = this.direcaoOrdenacao;

        this.filtroAtivo = this.quantidadeFiltrosAtivos > 0;

        this.carregarListaAtual();
      });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.menuFiltrosAberto) {
      this.fecharMenuFiltros(true);
    }
    if (this.menuOrdenacaoAberto) {
      this.fecharMenuOrdenacao(true);
    }
  }

  get quantidadeFiltrosAtivos(): number {
    let count = 0;
    if (this.nomeAplicado) count++;
    if (this.marcaAplicada) count++;
    if (this.modeloAplicado) count++;
    if (this.precoMinAplicado !== null) count++;
    if (this.precoMaxAplicado !== null) count++;
    return count;
  }

  get temCamposPreenchidos(): boolean {
    return Boolean(
      this.filtroNome.trim() ||
      this.filtroMarca.trim() ||
      this.filtroModelo.trim() ||
      this.precoMin !== null ||
      this.precoMax !== null,
    );
  }

  toggleMenuFiltros(): void {
    this.menuOrdenacaoAberto = false;
    this.menuFiltrosAberto = !this.menuFiltrosAberto;
  }

  toggleMenuOrdenacao(): void {
    this.menuFiltrosAberto = false;
    this.menuOrdenacaoAberto = !this.menuOrdenacaoAberto;
  }

  fecharMenuOrdenacao(restaurarFoco = false): void {
    const estavaAberto = this.menuOrdenacaoAberto;
    this.menuOrdenacaoAberto = false;
    this.cdr.markForCheck();
    if (restaurarFoco && estavaAberto) {
      queueMicrotask(() => document.querySelector<HTMLButtonElement>('.sort-trigger-btn')?.focus());
    }
  }

  fecharMenuFiltros(restaurarFoco = false): void {
    const estavaAberto = this.menuFiltrosAberto;
    this.menuFiltrosAberto = false;
    this.cdr.markForCheck();
    if (restaurarFoco && estavaAberto) {
      queueMicrotask(() => this.filterTriggerBtn()?.nativeElement.focus());
    }
  }

  aplicarFiltro(): void {
    if ((this.precoMin !== null && this.precoMin < 0) || (this.precoMax !== null && this.precoMax < 0)) {
      this.snackBar.open('Os valores de preço devem ser maiores ou iguais a zero.', 'Fechar', {
        duration: 3500,
      });
      return;
    }

    if (this.precoMin !== null && this.precoMax !== null && this.precoMin > this.precoMax) {
      this.snackBar.open('O preço mínimo não pode ser maior que o preço máximo.', 'Fechar', {
        duration: 3500,
      });
      return;
    }

    this.pageIndex = 0;
    const queryParams = this.montarQueryParams();

    this.menuFiltrosAberto = false;
    this.router.navigate(['/admin/drones'], { queryParams });
  }

  aplicarOrdenacao(): void {
    this.pageIndex = 0;
    this.ordenarPorAplicado = this.ordenarPor;
    this.direcaoAplicada = this.direcaoOrdenacao;
    this.menuOrdenacaoAberto = false;
    this.router.navigate(['/admin/drones'], {
      queryParams: this.montarQueryParams(),
    });
  }

  private montarQueryParams(): Params {
    const queryParams: Params = {};

    const nome = (this.filtroNome || '').trim();
    const marca = (this.filtroMarca || '').trim();
    const modelo = (this.filtroModelo || '').trim();

    if (nome) {
      queryParams['nome'] = nome;
    }
    if (marca) {
      queryParams['marca'] = marca;
    }
    if (modelo) {
      queryParams['modelo'] = modelo;
    }
    if (this.precoMin !== null && !Number.isNaN(this.precoMin)) {
      queryParams['min'] = this.precoMin;
    }
    if (this.precoMax !== null && !Number.isNaN(this.precoMax)) {
      queryParams['max'] = this.precoMax;
    }
    if (this.ordenarPorAplicado !== 'id' || this.direcaoAplicada !== 'asc') {
      queryParams['ordenarPor'] = this.ordenarPorAplicado;
      queryParams['direcao'] = this.direcaoAplicada;
    }
    return queryParams;
  }

  removerFiltroIndividual(campo: CampoFiltroDrone): void {
    switch (campo) {
      case 'nome':
        this.filtroNome = '';
        break;
      case 'marca':
        this.filtroMarca = '';
        break;
      case 'modelo':
        this.filtroModelo = '';
        break;
      case 'min':
        this.precoMin = null;
        break;
      case 'max':
        this.precoMax = null;
        break;
    }
    this.aplicarFiltro();
  }

  limparFiltro(): void {
    this.filtroNome = '';
    this.filtroMarca = '';
    this.filtroModelo = '';
    this.precoMin = null;
    this.precoMax = null;
    this.filtroAtivo = false;
    this.menuFiltrosAberto = false;
    this.menuOrdenacaoAberto = false;
    this.pageIndex = 0;
    this.router.navigate(['/admin/drones']);
  }

  carregarDrones(): void {
    this.carregarListaAtual();
  }

  carregarListaAtual(): void {
    const filtros: DroneFiltroParams = {
      nome: this.nomeAplicado,
      marca: this.marcaAplicada,
      modelo: this.modeloAplicado,
      min: this.precoMinAplicado,
      max: this.precoMaxAplicado,
      ordenarPor: this.ordenarPorAplicado,
      direcao: this.direcaoAplicada,
    };

    this.carregando = true;
    this.erroCarregamento = false;
    this.cdr.markForCheck();
    this.droneService
      .findAll(this.pageIndex, this.pageSize, filtros)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (drones) => {
        this.carregando = false;
        this.dataSource.data = drones.items ?? [];
        this.pageIndex = drones.page ?? 0;
        this.pageSize = drones.pageSize ?? this.pageSize;
        this.totalItems = drones.totalItems ?? 0;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.carregando = false;
        this.dataSource.data = [];
        this.totalItems = 0;
        this.erroCarregamento = Boolean(err?.status !== 400 && err?.status !== 404);
        if (err?.status && err.status !== 400 && err.status !== 404) {
          this.snackBar.open('Erro ao consultar drones. Tente novamente.', 'Fechar', {
            duration: 3500,
          });
        }
        this.cdr.markForCheck();
      },
    });
  }

  excluirDrone(drone: Drone): void {
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        titulo: 'Excluir Drone',
        mensagem: `Deseja realmente excluir o drone "${drone.nome}"?`,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmado) => {
        if (!confirmado) {
          return;
        }
        this.droneService
          .delete(drone.id!)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.carregarListaAtual();
            },
            error: (err) => {
              console.error('Erro ao excluir drone', err);
              this.snackBar.open('Não foi possível excluir o drone.', 'Fechar', {
                duration: 3500,
              });
            },
          });
      });
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.carregarListaAtual();
  }

    abrirDetalhes(drone: Drone): void {
      this.dialog.open(DroneDetalhesDialog, {
        width: '720px',
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: '90vh',
        data: drone,
      });
    }
  gerenciarImagens(drone: Drone): void {
    this.dialog.open(DroneImagemDialog, {
      width: '880px',
      maxWidth: 'calc(100vw - 32px)',
      maxHeight: '90vh',
      data: drone,
    });
  }
  
}
