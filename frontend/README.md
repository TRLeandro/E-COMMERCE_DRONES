# Frontend — E-Commerce de Drones (Skyline Drones)

Single Page Application (SPA) da plataforma **Skyline Drones**, desenvolvida em **Angular 22.1** (100% Standalone, Signals, **Zoneless**, roteamento com guards funcionais e view transitions), estilizada com **Tailwind CSS v4** e **Angular Material v22**.

---

## Stack Tecnológica

- **Framework**: Angular `22.1` (Standalone Components, Signals, `@if`/`@for`/`@switch`, `withViewTransitions`, execução **zoneless**)
- **Linguagem**: TypeScript `~6.0`
- **UI & Design System**: Tailwind CSS `v4` (`@tailwindcss/postcss`) + Angular Material / CDK `v22`
- **Reatividade Assíncrona**: RxJS `7.8` + Angular Signals
- **Motion & Apresentação (`/` apenas)**: `gsap` (`3.15`) e `lenis` (`1.3`) carregados sob demanda por import dinâmico
- **Testes & Formatação**: Vitest `4.0` + JSDOM `28.0` e Prettier `3.8`

---

## Estrutura de Pastas (`src/app/`)

```text
frontend/
├── public/
│   └── landing/                  # Imagens WebP/JPG e render do drone 3D da landing
├── docs/
│   ├── backend-response.md       # Contrato HTTP (PageResponse + ProblemDetail RFC 7807)
│   └── landing/BRIEF.md          # Brief e decisões da landing "primeiro voo"
└── src/
    ├── styles.css                # Tokens @theme Skyline, elevação e import do motor fx
    ├── material-theme.scss       # Overrides Material escopados em .admin-shell e .storefront
    └── app/
        ├── app.config.ts         # Router (viewTransitions + inMemoryScrolling), HttpClient, AppInitializer
        ├── app.routes.ts         # Rotas públicas, /minha-conta (authGuard) e /admin (adminGuard)
        ├── core/
        │   ├── models/           # Interfaces TypeScript alinhadas aos DTOs do backend
        │   ├── resolvers/        # Resolvers de edição administrativa
        │   └── services/         # Serviços HTTP + auth/ (AuthService, AuthGuard, AuthInterceptor)
        ├── features/
        │   ├── auth/             # auth-shell, login, register, esqueci-senha, resetar-senha
        │   ├── ecommerce/        # layout + landing, home, drone-info, comparar, favoritos, carrinho, minha-conta, meus-pedidos
        │   └── admin/            # layout + CRUDs (drones, marcas, modelos, câmeras, fornecedores, promoções, admins, pedidos, conta)
        └── shared/
            ├── components/       # confirm-dialog, drone-3d-rig, drone-mark, titulo-pagina
            ├── fx/               # Diretiva FxScroll e sites-incriveis.css (exclusivos da landing)
            ├── motion/           # SmoothScrollService (Lenis), appMagnetic, appTilt, motion-tokens
            ├── pipes/            # moeda-brl.pipe.ts (brl)
            └── utils/            # drone-formatters.ts, pedido-helpers.ts
```

---

## Mapa de Rotas Principais (`app.routes.ts`)

| Escopo | Rotas | Proteção |
| :--- | :--- | :--- |
| Autenticação | `/login`, `/register`, `/esqueci-senha`, `/resetar-senha` | Pública |
| Vitrine Pública | `/` (landing), `/home` (catálogo), `/drone-info/:id`, `/comparar`, `/carrinho` | Pública (checkout exige login) |
| Área do Cliente | `/minha-conta` (`dados`, `pedidos`, `pedidos/:id`, `enderecos`, `seguranca`) e `/favoritos` (layout `MinhaConta`) | `authGuard` |
| Painel Admin | `/admin` (`drones`, `marcas`, `modelos`, `cameras`, `fornecedores`, `administradores`, `pedidos`, `promocoes`) | `adminGuard` (`ADMIN`) |
| Redirecionamentos | `/perfil`, `/enderecos`, `/drones`, `/marcas`, etc. | Redirecionam para `/minha-conta/*` e `/admin/*` |

---

## Convenções Arquiteturais e Visuais

- **Zoneless-First**: o app não utiliza `zone.js`. Estados alterados em callbacks assíncronos devem atualizar **Signals** ou invocar `ChangeDetectorRef.markForCheck()`, sempre com encerramento via `DestroyRef` + `takeUntilDestroyed()`.
- **Design Tokens**: toda cor e tipografia (`ink`, `paper`, `lime`, `leaf`, `amber`, `danger`, `font-display` Archivo, `font-body` Roboto Flex, `font-data` JetBrains Mono) reside no `@theme` de `src/styles.css`.
- **Escopo de Motion**: `FxScroll`, `SmoothScrollService` (Lenis) e GSAP são restritos à landing (`/`) e carregados via lazy loading para preservar o bundle inicial e respeitar `prefers-reduced-motion`.
- **Segurança OIDC**: o frontend comunica-se exclusivamente com o backend Quarkus (`http://localhost:8080`). `AuthInterceptor` injeta `Bearer` apenas em rotas protegidas (nunca em leituras públicas do catálogo ou ViaCEP), tenta renovação transparente via `POST /auth/refresh` em respostas `401` e redireciona ao `/login` quando a sessão expira.

---

## Comandos de Desenvolvimento, Build e Testes

```bash
# Instalar dependências (Node.js 20+)
npm install

# Servidor de desenvolvimento (http://localhost:4200)
npm start

# Build de produção (valida TypeScript, templates e budgets)
npm run build

# Suíte completa de testes automatizados (Vitest + JSDOM)
npm test

# Modo watch do Vitest
npx vitest

# Verificar formatação Prettier
npx prettier --check .
```

---

## Documentação Relacionada

- [Diretrizes do Frontend (`frontend/AGENTS.md`)](AGENTS.md)
- [Contrato de Respostas da API (`frontend/docs/backend-response.md`)](docs/backend-response.md)
- [Brief da Landing (`frontend/docs/landing/BRIEF.md`)](docs/landing/BRIEF.md)
- [Contexto do Projeto (`docs/CONTEXTO_PROJETO.md`)](../docs/CONTEXTO_PROJETO.md)
