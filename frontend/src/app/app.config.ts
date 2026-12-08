import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  ViewTransitionInfo,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './core/services/auth/AuthInterceptor';
import { AuthService } from './core/services/auth/AuthService';

import { MatPaginatorIntl } from '@angular/material/paginator';
import { getCustomPaginatorIntl } from './shared/custom-paginator-intl';

function isRotaAdmin(snapshot: ActivatedRouteSnapshot | null): boolean {
  let atual: ActivatedRouteSnapshot | null = snapshot;
  while (atual) {
    if (atual.routeConfig?.path === 'admin') {
      return true;
    }
    if (atual.url.length > 0) {
      return atual.url[0].path === 'admin';
    }
    atual = atual.firstChild;
  }
  return false;
}

export function handleViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
  // Evita fade/deslocamento da tela inteira (incluindo a sidebar fixa) nas trocas internas do painel admin.
  if (isRotaAdmin(from) && isRotaAdmin(to)) {
    transition.skipTransition();
    return;
  }

  // Roteamento de foco acessível ao finalizar a transição de rota (same-document-transitions)
  void transition.finished.finally(() => {
    const main = document.getElementById('conteudo-loja');
    if (main && document.activeElement === document.body) {
      main.focus({ preventScroll: true });
    }
  });
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: handleViewTransitionCreated,
      }),
    ),
    provideClientHydration(),
    provideHttpClient(
      withInterceptors([authInterceptor])
    ),
    provideAppInitializer(() => inject(AuthService).inicializarSessao()),
    { provide: MatPaginatorIntl, useFactory: getCustomPaginatorIntl }
  ]
};
