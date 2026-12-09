import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

export type TemaAplicacao = 'light' | 'dark';

const CHAVE_STORAGE = 'skyline.theme';
const COR_TEMA_CLARO = '#17211b';
const COR_TEMA_ESCURO = '#0d1410';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly theme = signal<TemaAplicacao>(this.resolverTemaInicial());
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    this.aplicarNoDom(this.theme(), false);
  }

  toggle(): void {
    this.setTheme(this.isDark() ? 'light' : 'dark');
  }

  setTheme(tema: TemaAplicacao): void {
    this.theme.set(tema);
    this.aplicarNoDom(tema, true);
  }

  private resolverTemaInicial(): TemaAplicacao {
    const attrDom = this.doc.documentElement?.dataset?.['theme'];
    if (attrDom === 'dark' || attrDom === 'light') {
      return attrDom;
    }

    try {
      const salvo = this.doc.defaultView?.localStorage?.getItem(CHAVE_STORAGE);
      if (salvo === 'dark' || salvo === 'light') {
        return salvo;
      }
    } catch {
      // storage indisponível
    }

    try {
      const win = this.doc.defaultView;
      if (win && typeof win.matchMedia === 'function') {
        return win.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch {
      // matchMedia indisponível
    }

    return 'light';
  }

  private aplicarNoDom(tema: TemaAplicacao, persistir: boolean): void {
    const html = this.doc.documentElement;
    if (html) {
      html.dataset['theme'] = tema;
      html.classList.toggle('dark', tema === 'dark');
    }

    const metaThemeColor = this.doc.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', tema === 'dark' ? COR_TEMA_ESCURO : COR_TEMA_CLARO);
    }

    if (persistir) {
      try {
        this.doc.defaultView?.localStorage?.setItem(CHAVE_STORAGE, tema);
      } catch {
        // storage indisponível
      }
    }
  }
}
