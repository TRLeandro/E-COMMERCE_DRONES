import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ThemeService } from '../../../core/services/ThemeService';

export type VarianteThemeToggle = 'store' | 'admin-sidebar' | 'auth' | 'drawer';

@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <button
      type="button"
      [class]="classesBotao()"
      [attr.aria-pressed]="themeService.isDark()"
      [attr.aria-label]="rotuloAcessivel()"
      [attr.title]="rotuloAcessivel()"
      (click)="themeService.toggle()">
      <mat-icon [class]="classeIcone()" aria-hidden="true">
        {{ themeService.isDark() ? 'light_mode' : 'dark_mode' }}
      </mat-icon>
      @if (mostrarRotulo()) {
        <span class="truncate">{{ themeService.isDark() ? 'Modo claro' : 'Modo escuro' }}</span>
      }
    </button>
  `,
})
export class ThemeToggleComponent {
  readonly themeService = inject(ThemeService);
  readonly variante = input<VarianteThemeToggle>('store');
  readonly mostrarRotulo = input(false);

  readonly rotuloAcessivel = computed(() =>
    this.themeService.isDark() ? 'Ativar modo claro' : 'Ativar modo escuro',
  );

  readonly classesBotao = computed(() => {
    switch (this.variante()) {
      case 'admin-sidebar':
        return [
          'mb-1 flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl border-0 bg-transparent px-3 text-[14.5px] font-medium text-[#c3cfc6] transition-colors hover:bg-white/6 hover:text-white',
          this.mostrarRotulo() ? 'justify-start' : 'justify-center',
        ].join(' ');
      case 'drawer':
        return 'flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl border-0 bg-transparent px-3.5 py-2.5 text-[15px] font-semibold text-ink transition-colors hover:bg-mist';
      case 'auth':
        return 'inline-flex size-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-ink transition-colors hover:border-ink hover:bg-mist';
      case 'store':
      default:
        return 'header-action inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border-0 bg-transparent text-ink transition-colors hover:bg-mist';
    }
  });

  readonly classeIcone = computed(() => {
    switch (this.variante()) {
      case 'admin-sidebar':
        return 'shrink-0 !text-[#8a9a8f]';
      default:
        return 'text-leaf';
    }
  });
}
