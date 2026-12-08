interface JsdomGlobal {
  jsdom?: {
    window?: {
      localStorage?: Storage;
      sessionStorage?: Storage;
    };
  };
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();

  return {
    get length(): number {
      return store.size;
    },
    clear(): void {
      store.clear();
    },
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number): string | null {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
  };
}

function ensureWebStorage(name: 'localStorage' | 'sessionStorage'): void {
  const jsdomWindow = (globalThis as unknown as JsdomGlobal).jsdom?.window;
  const jsdomStorage = jsdomWindow?.[name];

  // No Node.js 25/26+, `localStorage`/`sessionStorage` existem em `globalThis`,
  // o que faz o `populateGlobal` do Vitest não sobrescrevê-los com o Storage do JSDOM.
  // Sem `--localstorage-file`, o getter nativo do Node retorna `undefined`.
  if (jsdomStorage && typeof jsdomStorage.getItem === 'function') {
    Object.defineProperty(globalThis, name, {
      value: jsdomStorage,
      configurable: true,
      writable: true,
    });
    return;
  }

  let currentStorage: unknown;
  try {
    currentStorage = globalThis[name];
  } catch {
    currentStorage = undefined;
  }

  if (!currentStorage || typeof (currentStorage as Storage).getItem !== 'function') {
    Object.defineProperty(globalThis, name, {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  }
}

ensureWebStorage('localStorage');
ensureWebStorage('sessionStorage');
