import { ActivatedRouteSnapshot, Route, UrlSegment } from '@angular/router';
import { vi } from 'vitest';
import { handleViewTransitionCreated } from './app.config';

function criarSnapshotArvore(caminhos: { path: string; segmento?: string }[]): ActivatedRouteSnapshot {
  let filhoAtual: ActivatedRouteSnapshot | null = null;

  for (let i = caminhos.length - 1; i >= 0; i--) {
    const item = caminhos[i];
    const snapshot = new ActivatedRouteSnapshot();
    const routeConfig: Route = { path: item.path };
    Object.defineProperty(snapshot, 'routeConfig', { value: routeConfig, configurable: true });
    Object.defineProperty(snapshot, 'url', {
      value: item.segmento ? [new UrlSegment(item.segmento, {})] : [],
      configurable: true,
    });
    Object.defineProperty(snapshot, 'firstChild', { value: filhoAtual, configurable: true });
    filhoAtual = snapshot;
  }

  const root = new ActivatedRouteSnapshot();
  Object.defineProperty(root, 'routeConfig', { value: null, configurable: true });
  Object.defineProperty(root, 'url', { value: [], configurable: true });
  Object.defineProperty(root, 'firstChild', { value: filhoAtual, configurable: true });
  return root;
}

function criarTransitionMock(): {
  transition: ViewTransition;
  skipTransition: ReturnType<typeof vi.fn>;
} {
  const skipTransition = vi.fn();
  const transition: ViewTransition = {
    finished: Promise.resolve(),
    ready: Promise.resolve(),
    updateCallbackDone: Promise.resolve(),
    types: new Set<string>(),
    skipTransition,
  };
  return { transition, skipTransition };
}

describe('handleViewTransitionCreated', () => {
  afterEach(() => {
    document.getElementById('conteudo-loja')?.remove();
  });

  it('deve pular a View Transition nas trocas internas do painel admin (/admin/drones -> /admin/marcas)', () => {
    const from = criarSnapshotArvore([
      { path: 'admin', segmento: 'admin' },
      { path: 'drones', segmento: 'drones' },
    ]);
    const to = criarSnapshotArvore([
      { path: 'admin', segmento: 'admin' },
      { path: 'marcas', segmento: 'marcas' },
    ]);
    const { transition, skipTransition } = criarTransitionMock();

    handleViewTransitionCreated({ transition, from, to });

    expect(skipTransition).toHaveBeenCalledTimes(1);
  });

  it('deve manter a View Transition ao entrar no painel admin a partir da loja (/home -> /admin/drones)', () => {
    const from = criarSnapshotArvore([
      { path: '' },
      { path: 'home', segmento: 'home' },
    ]);
    const to = criarSnapshotArvore([
      { path: 'admin', segmento: 'admin' },
      { path: 'drones', segmento: 'drones' },
    ]);
    const { transition, skipTransition } = criarTransitionMock();

    handleViewTransitionCreated({ transition, from, to });

    expect(skipTransition).not.toHaveBeenCalled();
  });

  it('deve manter a View Transition ao sair do painel admin para a loja (/admin/drones -> /)', () => {
    const from = criarSnapshotArvore([
      { path: 'admin', segmento: 'admin' },
      { path: 'drones', segmento: 'drones' },
    ]);
    const to = criarSnapshotArvore([{ path: '' }, { path: '' }]);
    const { transition, skipTransition } = criarTransitionMock();

    handleViewTransitionCreated({ transition, from, to });

    expect(skipTransition).not.toHaveBeenCalled();
  });

  it('deve manter a View Transition entre telas da loja e mover o foco para #conteudo-loja ao finalizar', async () => {
    const main = document.createElement('main');
    main.id = 'conteudo-loja';
    main.tabIndex = -1;
    document.body.appendChild(main);
    const focusSpy = vi.spyOn(main, 'focus');

    const from = criarSnapshotArvore([{ path: '' }, { path: '' }]);
    const to = criarSnapshotArvore([
      { path: '' },
      { path: 'home', segmento: 'home' },
    ]);
    const { transition, skipTransition } = criarTransitionMock();

    handleViewTransitionCreated({ transition, from, to });
    await transition.finished;
    await Promise.resolve();

    expect(skipTransition).not.toHaveBeenCalled();
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });
});
