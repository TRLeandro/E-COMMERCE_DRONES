import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { CalculoFreteResponse, ItemFreteRequest } from '../../../core/models/frete/Frete';
import { FreteService } from '../../../core/services/FreteService';
import { formatarPreco } from '../../utils/drone-formatters';
import { extrairMensagemErroApi } from '../../utils/pedido-helpers';

@Component({
  selector: 'app-frete-simulador',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="mt-4 rounded-2xl border border-line bg-surface p-4">
      <div class="flex items-center gap-2">
        <mat-icon class="!text-lg text-leaf" aria-hidden="true">local_shipping</mat-icon>
        <p class="m-0 text-sm font-semibold text-ink">Calcular frete e prazo</p>
      </div>

      <form class="mt-3 flex flex-wrap gap-2" (submit)="$event.preventDefault(); calcular()">
        <label class="sr-only" for="frete-cep-input">CEP de entrega</label>
        <input
          id="frete-cep-input"
          type="text"
          inputmode="numeric"
          maxlength="9"
          placeholder="00000-000"
          class="h-11 min-w-0 flex-1 rounded-xl border border-line-input bg-paper px-3 font-data text-sm text-ink outline-none placeholder:text-placeholder focus:border-leaf focus:ring-2 focus:ring-leaf/20"
          [value]="cep()"
          (input)="aoDigitarCep($event)" />
        <button
          type="submit"
          class="h-11 cursor-pointer rounded-xl bg-ink px-4 text-sm font-semibold text-white transition-colors hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-50"
          [disabled]="carregando() || itens().length === 0">
          {{ carregando() ? 'Calculando...' : 'Calcular' }}
        </button>
      </form>

      @if (erro()) {
        <p class="m-0 mt-2.5 rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger" role="alert">
          {{ erro() }}
        </p>
      }

      @if (resultado(); as res) {
        <div class="mt-3 grid gap-2" aria-live="polite">
          <p class="m-0 text-xs text-subtle">
            Entrega para <strong class="font-data text-ink">{{ res.cepDestino }}</strong> ({{ res.ufDestino }})
          </p>
          @for (opcao of res.opcoes; track opcao.modalidade) {
            <div class="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm">
              <div class="min-w-0">
                <p class="m-0 font-semibold text-ink">{{ opcao.nome }}</p>
                <p class="m-0 text-xs text-muted">
                  {{ opcao.prazoDiasUteis }} {{ opcao.prazoDiasUteis === 1 ? 'dia útil' : 'dias úteis' }}
                </p>
              </div>
              <div class="text-right font-data">
                @if (opcao.gratis) {
                  <span class="inline-block rounded-full bg-mist-green px-2.5 py-0.5 text-xs font-bold text-leaf-deep">
                    Grátis
                  </span>
                } @else {
                  <span class="font-bold text-ink">{{ formatarPreco(opcao.valor) }}</span>
                }
              </div>
            </div>
          }
          @if (res.subtotalItens < res.valorMinimoFreteGratis) {
            <p class="m-0 text-[11px] text-subtle">
              Frete Econômico grátis automático em pedidos a partir de {{ formatarPreco(res.valorMinimoFreteGratis) }}.
            </p>
          }
        </div>
      }
    </div>
  `,
})
export class FreteSimuladorComponent {
  private readonly freteService = inject(FreteService);
  private readonly destroyRef = inject(DestroyRef);

  readonly itens = input.required<ItemFreteRequest[]>();

  readonly cep = signal('');
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly resultado = signal<CalculoFreteResponse | null>(null);
  readonly formatarPreco = formatarPreco;

  private ultimoCepValido = '';

  constructor() {
    effect(() => {
      const lista = this.itens();
      if (this.ultimoCepValido && lista.length > 0) {
        this.executarCalculo(this.ultimoCepValido, lista);
      } else if (lista.length === 0) {
        this.resultado.set(null);
      }
    });
  }

  aoDigitarCep(event: Event): void {
    const bruto = (event.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 8);
    const formatado = bruto.length > 5 ? `${bruto.slice(0, 5)}-${bruto.slice(5)}` : bruto;
    this.cep.set(formatado);
    this.erro.set('');
  }

  calcular(): void {
    const digitos = this.cep().replace(/\D/g, '');
    if (digitos.length !== 8) {
      this.erro.set('Informe um CEP válido com 8 dígitos.');
      this.resultado.set(null);
      return;
    }

    const itensAtuais = this.itens();
    if (itensAtuais.length === 0) {
      this.erro.set('Adicione itens para simular o frete.');
      return;
    }

    this.ultimoCepValido = digitos;
    this.executarCalculo(digitos, itensAtuais);
  }

  private executarCalculo(cepDigitos: string, itens: ItemFreteRequest[]): void {
    this.carregando.set(true);
    this.erro.set('');
    this.freteService
      .calcular({ cepDestino: cepDigitos, itens })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          this.resultado.set(resposta);
          this.carregando.set(false);
        },
        error: (err: unknown) => {
          this.resultado.set(null);
          this.erro.set(extrairMensagemErroApi(err, 'Não foi possível calcular o frete para este CEP.'));
          this.carregando.set(false);
        },
      });
  }
}
