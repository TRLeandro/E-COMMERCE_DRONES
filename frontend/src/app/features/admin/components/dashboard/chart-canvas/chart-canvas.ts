import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

@Component({
  selector: 'app-chart-canvas',
  standalone: true,
  template: `
    <div class="relative w-full" [style.height.px]="altura()">
      <canvas #canvas role="img" [attr.aria-label]="ariaLabel()"></canvas>
    </div>
  `,
})
export class ChartCanvasComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  readonly config = input.required<ChartConfiguration>();
  readonly ariaLabel = input.required<string>();
  readonly altura = input<number>(260);

  constructor() {
    effect(() => {
      const cfg = this.config();
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas) {
        return;
      }

      this.destruirGrafico();

      let ctx: CanvasRenderingContext2D | null = null;
      try {
        ctx = canvas.getContext('2d');
      } catch {
        ctx = null;
      }
      if (!ctx) {
        return;
      }

      this.chart = new Chart(ctx, cfg);
    });

    this.destroyRef.onDestroy(() => {
      this.destruirGrafico();
    });
  }

  private destruirGrafico(): void {
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
  }
}
