# Contexto do Projeto - E-Commerce de Drones

Este documento consolida a visão estratégica, arquitetura de software, stack tecnológica, estado atual de implementação e roadmap de pendências do projeto **E-Commerce de Drones**.

---

## 1. Visão do Projeto

O **E-Commerce de Drones** é uma solução completa para comércio eletrônico de veículos aéreos não tripulados (drones), sensores e câmeras de alta precisão, peças e acessórios voltados tanto para o público entusiasta/cinematográfico quanto profissional e industrial.

O sistema atende a dois perfis principais de usuários:
1. **Administrador (`ADMIN`)**:
   - Controle total do catálogo de produtos (Drones, Marcas, Modelos, Câmeras).
   - Gestão de fornecedores parceiros e estoque de produtos.
   - Configuração de campanhas promocionais com descontos percentuais e controle de vigência.
   - Supervisão e análise de pedidos de clientes e pagamentos realizados.
   - Gestão de usuários administrativos.
2. **Cliente (`CLIENTE`)**:
   - Cadastro e autenticação segura na plataforma.
   - Visualização do catálogo de produtos com galeria de imagens, especificações técnicas detalhadas e preços promocionais.
   - Avaliação de produtos comprados e gestão de lista de favoritos.
   - Gestão de múltiplos endereços de entrega com seleção de endereço principal.
   - Montagem de pedidos e realização de pagamento via PIX ou Cartão de Crédito.
   - Consulta de histórico de pedidos e cancelamento com estorno automático de estoque.

---

## 2. Estrutura do Repositório (Monorepo)

O projeto é estruturado em um monorepo contendo backend e frontend desacoplados:

```
E-COMMERCE_DRONES/
├── AGENTS.md                 # Diretrizes para agentes de IA e desenvolvedores
├── compose.yaml              # Orquestração local de AWS Emulator (S3), Keycloak (IAM), RabbitMQ e Mailpit
├── docker/                   # Dockerfiles e configurações locais (aws-emulator e keycloak)
├── docs/                     # Documentação viva do projeto
│   ├── CONTEXTO_PROJETO.md   # Visão, stack, arquitetura, progresso e roadmap
│   ├── REGRAS_NEGOCIO.md     # Entidades, validações, fluxos e regras de negócio
│   └── modelo.plantuml       # Diagrama PlantUML do modelo de dados
├── backend/                  # API REST em Quarkus / Java 25
│   ├── src/
│   │   ├── main/
│   │   │   ├── java/drones/  # Controllers, Services, Repositories, DTOs, Mappers, Models
│   │   │   └── resources/    # application.properties, import.sql (seed), chaves JWT
│   │   └── test/             # Testes automatizados (JUnit 5, RestAssured)
│   └── pom.xml               # Gerenciador de dependências Maven
└── frontend/                 # SPA em Angular v22 com Tailwind CSS e Angular Material
    ├── src/
    │   ├── app/
    │   │   ├── core/         # Models, Services HTTP, Resolvers, Guards de Autenticação
    │   │   ├── features/     # Módulos funcionais (admin, ecommerce, auth)
    │   │   └── shared/       # Componentes reutilizáveis (dialogs, paginadores)
    │   └── styles.css        # Configurações globais e tema Tailwind/Material
    └── package.json          # Dependências npm
```

---

## 3. Stack Tecnológica

### Backend
- **Linguagem & Runtime**: Java 25 (OpenJDK).
- **Framework Principal**: [Quarkus](https://quarkus.io/) v3.32.4.
- **Camada REST & OpenAPI**: Quarkus REST (`quarkus-rest`, `quarkus-rest-jackson`) e SmallRye OpenAPI (`quarkus-smallrye-openapi` / Swagger UI).
- **Persistência**: Hibernate ORM com Panache (`quarkus-hibernate-orm-panache`), utilizando PostgreSQL (`quarkus-jdbc-postgresql`) e migrations versionadas com **Flyway** (`quarkus-flyway` + `flyway-database-postgresql`) ativas no perfil `%prod`.
- **Observabilidade / Health**: SmallRye Health (`quarkus-smallrye-health`) expondo `/q/health/ready` e `/q/health/live` (validando PostgreSQL e mensageria).
- **Validação de Dados**: Hibernate Validator (`quarkus-hibernate-validator` com anotações padrão e customizadas como `@CNPJ`).
- **Segurança & IAM**: **Keycloak** (OAuth 2.0 / OpenID Connect, Realm `drones`, Client confidencial `drones-backend`, roles `ADMIN` e `CLIENTE`) integrado via **Quarkus OIDC** (`quarkus-oidc`) e Keycloak Admin REST API intermediados pelo backend; nenhuma senha armazenada no PostgreSQL.
- **Comunicação / Notificações e Relatórios**: Quarkus Mailer (`quarkus-mailer`) + Quarkus Qute (`quarkus-qute`) para e-mails transacionais em HTML na identidade Skyline Drones (Mailpit em `%dev`, SMTP em produção) e relatórios executivos em PDF renderizados com **OpenHTMLToPDF** (`openhtmltopdf-pdfbox`).
- **Mensageria e Filas**: **RabbitMQ** via SmallRye Reactive Messaging (`quarkus-messaging-rabbitmq`) e Fault Tolerance (`quarkus-smallrye-fault-tolerance`) para retries e Dead Letter Queues (`drones.dlx`).
- **Agendamento**: Quarkus Scheduler (`quarkus-scheduler`) para tarefas recorrentes de background (expiração de pedidos após 24h).
- **Gateway de Pagamento**: **Asaas Sandbox** (`AsaasHttpClient`) via REST v3 (`PIX` com QR Code/copia-e-cola e `CREDIT_CARD` via `invoiceUrl` hospedado), webhooks assíncronos e estorno real (`refund`).
- **Armazenamento de Mídia**: Object Storage compatível com Amazon S3 via `quarkus-amazon-s3` (AWS SDK v2), integrado ao **AWS Emulator** (`aws/aws-emulator`, HTTPS na porta `9297`) em desenvolvimento (`compose.yaml`) e a **MinIO** persistente (ou S3/R2 cloud via variáveis de ambiente) no ambiente VPS (`docker-compose.vps.yml`).
- **Testes**: JUnit 5, Quarkus Test Security, RestAssured e Mockito.

### Frontend
- **Framework SPA**: [Angular](https://angular.dev/) v22.1.
- **Linguagem**: TypeScript ~6.0.
- **Componentes de UI**: Angular Material v22 (`@angular/material`, `@angular/cdk`) para modais, tabelas, formulários, autocomplete e paginação; **Chart.js** (tree-shaken, carregado apenas no chunk sob demanda do Dashboard administrativo).
- **Estilização**: Tailwind CSS v4 (`@tailwindcss/postcss`) para design responsivo e utilitários modernos.
- **Gerenciamento Assíncrono**: RxJS 7.8 e Signals do Angular.
- **Roteamento**: Angular Router com roteamento desacoplado, guards funcionais (`authGuard`) e resolvers (`DroneResolver`, `FornecedorResolver`, etc.).
- **Runner de Testes**: Vitest (`@vitest/runner`).

---

## 4. Decisões Arquiteturais Tomadas

1. **Separação Estrita de Contratos de API (DTOs)**:
   - Entidades JPA de banco de dados (`drones.model.*`) nunca são expostas diretamente nos endpoints REST.
   - Foram implementados DTOs específicos de entrada (`*RequestDTO`) e saída (`*ResponseDTO`), garantindo versionamento seguro e impedindo vazamento de dados sensíveis (senhas, dados internos).
   - O mapeamento entre DTOs e entidades é isolado em classes `*Mapper` dedicadas.

2. **Tratamento Centralizado de Exceções (RFC 7807)**:
   - Criação de mappers JAX-RS para captura global de exceções retornando `ProblemDetail` (`Content-Type: application/problem+json`):
     - `ValidationExceptionMapper`: intercepta `ValidationException` de negócio e retorna HTTP `422` estruturado com `field` e lista `errors`.
     - `ConstraintViolationExceptionMapper`: intercepta validações automáticas do Hibernate Validator retornando HTTP `422` com `errors[]`.
     - `NotFoundExceptionMapper`: padroniza respostas HTTP `404`.
     - `UnauthorizedExceptionMapper` e `SecurityUnauthorizedExceptionMapper`: padronizam HTTP `401`.
     - `ForbiddenExceptionMapper`: padroniza HTTP `403`.
     - `OptimisticLockExceptionMapper`: retorna HTTP `409` protegendo concorrência e integridade transacional.
     - `WebApplicationExceptionMapper`: padroniza demais exceções HTTP JAX-RS.

3. **Padronização das Respostas JSON**:
   - Endpoints de recurso único retornam diretamente o DTO (`*ResponseDTO`) em HTTP `200`/`201` (ou `204 No Content` quando aplicável).
   - Listagens paginadas utilizam o encapsulador `PageResponse<T>` com `{ items, page, pageSize, totalItems, totalPages }`.
   - Respostas de erro utilizam RFC 7807 (`ProblemDetail`: `{ type, title, status, detail, instance, timestamp, field?, errors? }`).

4. **Autenticação e Autorização OAuth 2.0 / OIDC via Keycloak (Intermediada pelo Backend)**:
   - O **Keycloak** (`realm: drones`, porta `8180` em dev via `compose.yaml`) atua como provedor de identidade (IAM), emitindo tokens JWT/OIDC e armazenando credenciais e papéis (`ADMIN`, `CLIENTE`).
   - O frontend Angular comunica-se exclusivamente com o backend Quarkus (`/auth/login`, `/auth/refresh`, `/auth/me`, `/auth/logout`, `/clientes`), nunca diretamente com o Keycloak nem armazenando segredos do client.
   - Os endpoints protegidos validam o token via `quarkus-oidc` (`realm_access/roles`, `preferred_username`) com `quarkus.http.auth.proactive=false` para rotas públicas e `AuthenticatedUserResolver` baseado em `SecurityIdentity`.
   - Erros 401 e 403 do Quarkus Security são padronizados em RFC 7807 (`application/problem+json`).

5. **Integridade Relacional do Domínio de Catálogo**:
   - As entidades `Marca` e `Modelo` foram separadas em tabelas relacionais próprias para evitar inconsistências de digitação.
   - Ao cadastrar um `Drone` ou `Camera`, valida-se no service se o `Modelo` selecionado pertence de fato à `Marca` informada.

6. **Snapshot Imutável de Endereço no Pedido**:
   - Quando um pedido é gerado, os dados do endereço escolhido pelo cliente (ou o endereço principal no fluxo legado) são gravados diretamente nas colunas `ruaEntrega`, `bairroEntrega`, `cidadeEntrega`, `estadoEntrega` e `cepEntrega` da tabela `pedido`.
   - Isso garante que alterações posteriores no cadastro de endereços do cliente não distorçam o histórico fiscal e logístico de pedidos já realizados.

7. **Estratégia de Herança para Pagamentos**:
   - Utilização de `@Inheritance(strategy = InheritanceType.JOINED)` na entidade abstrata `Pagamento`, com as especializações `PagamentoPix` e `PagamentoCartao`.
   - Permite consultas polimórficas mantendo os dados específicos de cada método em tabelas normalizadas.

8. **Controle Estrito de Estoque**:
   - Criação de pedido reserva/baixa estoque imediatamente.
   - Cancelamento de pedido (seja por cliente ou admin) estorna as quantidades correspondentes de volta ao estoque do drone de forma atômica (`@Transactional`).

9. **Governança e Padronização Backend (Skill `quarkus-backend`)**:
   - Implantação da skill `.agents/skills/quarkus-backend` para orientar a implementação e revisão em camadas (`Resource -> Service -> Repository -> Entity`), DTOs imutáveis via Records, blindagem contra IDOR, isolamento de usuários e proibição de vazamento de entidades JPA.

10. **Padrão de Persistência, Schema e Concorrência (Skill `persistencia-postgresql`)**:
    - Implantação da skill `.agents/skills/persistencia-postgresql` para governança de entidades JPA (atributos privados e acessores explícitos), repositórios Panache com queries parametrizadas, migrations SQL versionadas via Flyway, restrições e integridade referencial, isolamento entre tenants (prevenção de relações cruzadas) e controle de concorrência (otimista via `@Version` e pessimista via `FOR UPDATE`).
    - Exigência de portão de aprovação formal para qualquer alteração que represente nova decisão de domínio.

11. **Padrão e Governança de Frontend Standalone (Skill `angular-frontend`)**:
    - Implantação da skill `.agents/skills/angular-frontend` para governança da arquitetura Angular standalone, novos controles de fluxo (`@if`, `@for`, `@switch`), Signals, formulários reativos tipados, validações de domínio brasileiro (CPF, CNPJ, CEP), serviços HTTP sem criação de endpoints ou campos inventados, autenticação JWT com interceptor, guards de rota, tratamento estrito dos 4 estados de UI (Loading, Success, Empty, Error) e verificação de integridade via build de produção.

12. **Governança de Testes Frontend e Validação Comportamental (Skill `testes-frontend`)**:
    - Implantação da skill `.agents/skills/testes-frontend` para orientar a criação, revisão, execução e auditoria de testes unitários e de integração no Angular 22 com Vitest e JSDOM.
    - Foco em comportamento observável (matriz das 12 dimensões: renderização, interação, validações, chamadas HTTP, fluxos de sucesso, fluxos de erro 400/500, loading, empty state, navegação, autorização/guards, sessão 401 e prevenção de envio duplicado).
    - Exigência estrita de comprovação com evidência real de terminal, proibindo declarações nominais de aprovação ou cobertura sem logs concretos.

13. **Motor de rolagem para páginas de apresentação (`shared/fx`)**:
    - A landing (`/`) usa o motor *Sites Incríveis* portado para a diretiva Angular `FxScroll` (`shared/fx/fx-scroll.ts`), com a mesma API de atributos `data-fx-*` (revelações, texto que se monta, contadores, cenas fixas com `--progresso`, trilho, etapas, fundo que viaja, paralaxe) e o CSS original `shared/fx/sites-incriveis.css` (importado em `styles.css`).
    - Diferente do script original, a diretiva se arma após a renderização, observa o DOM para armar elementos criados depois (`@if`/dados da API) e remove listeners/observers ao ser destruída, então nada vaza entre navegações da SPA. Respeita `prefers-reduced-motion` e, sem `IntersectionObserver` (JSDOM), mostra tudo estático.
    - Comportamento sob medida (ex.: o altímetro e as hélices da landing) fica no componente da página, nunca no motor. Telas de tarefa (catálogo, checkout, admin) não usam scrollytelling.
    - A landing é carregada sob demanda (`loadComponent`) para não pesar no bundle inicial. Brief e decisões de design em `frontend/docs/landing/BRIEF.md`.

14. **Armazenamento de Imagens em Object Storage S3 (`DroneImageStorage`)**:
    - O armazenamento local em disco (`backend/uploads/`) foi substituído pela interface `DroneImageStorage`, implementada em produção/desenvolvimento por `S3DroneImageStorage` usando `S3Client` (`quarkus-amazon-s3`).
    - Em `%dev`, o backend aponta para o **AWS Emulator** (`https://127.0.0.1:9297`) com `path-style-access=true`, validando TLS pelo `truststore.p12` gerado no volume `./.aws-emulator/9297/` e garantindo criação automática do bucket (`drones-imagens`) na inicialização e sob demanda caso o emulador em memória seja reiniciado.
    - A entrega das imagens para o frontend permanece via streaming/proxy pelo endpoint público `GET /drones/imagens/{id}/arquivo`, mantendo o bucket privado, preservando o contrato REST e evitando erros de certificado autoassinado no navegador.
    - Nos testes automatizados (`%test`), `InMemoryDroneImageStorage` (`@Alternative @Priority(1)`) substitui o S3 real para manter `./mvnw test` independente de containers.

15. **Mensageria Assíncrona Pós-Commit e Templates HTML Qute (Fase 1)**:
    - A publicação para o RabbitMQ ocorre somente após o commit da transação no PostgreSQL via eventos CDI (`@Observes(during = TransactionPhase.AFTER_SUCCESS)`), impedindo mensagens fantasmas em rollbacks.
    - Os consumers aplicam retry limitado (`@Retry`) com encaminhamento automático para Dead Letter Queues (`notificacoes.email.dlq`, `estoque.estorno.dlq`) via `failure-strategy=reject` e garantem idempotência persistida pela entidade `EventoProcessado` (além da flag `Pedido.estoqueEstornado` e lock pessimista ordenado no estorno de estoque).
    - As filas iniciais cobrem notificações por e-mail (`notificacoes.email`, com layout base Qute e 7 templates HTML personalizados) e estorno assíncrono de estoque (`estoque.estorno`).

16. **Cobrança Real Asaas Sandbox, Pagamento 100% Assíncrono e Janela de 24h (Fase 2)**:
    - O checkout cria o pedido com baixa síncrona de estoque (`FOR UPDATE`), define `expiraEm = +24h`, registra uma tentativa `Pagamento` com status `PROCESSANDO` e publica pós-commit na fila `pagamentos.processamento`.
    - O consumer `ProcessarPagamentoConsumer` integra-se ao Asaas Sandbox (`AsaasHttpClient`), obtendo QR Code PIX (`pixQrCodeBase64` / `pixCopiaECola`) ou link hospedado (`invoiceUrl`) para cartão (mantendo dados sensíveis fora do servidor).
    - Webhooks recebidos em `POST /webhooks/asaas` (autenticados via header `asaas-access-token` em tempo constante) são enfileirados em `pagamentos.webhooks` e processados de forma idempotente, suportando múltiplas tentativas `1:N` dentro da janela de 24h em caso de recusa (`RECUSADO`).
    - O scheduler `PedidoExpiracaoScheduler` cancela pedidos pendentes vencidos após 24h, cancela cobranças abertas no Asaas e aciona `estoque.estorno`.
    - Cancelamentos antes de `ENVIADO` disparam estorno financeiro real (`refund`) no Asaas quando o pedido já estava `PAGO` ou `EM_SEPARACAO`, e administradores podem avançar pedidos (`EM_SEPARACAO` → `ENVIADO` com rastreio → `ENTREGUE`) com notificações automáticas por e-mail.

---

## 5. Estado Atual de Implementação

### Backend (Concluído)
- [x] Arquitetura base Quarkus com Hibernate Panache configurada.
- [x] Governança e diretrizes de desenvolvimento padronizadas via skill `quarkus-backend`.
- [x] Governança e padronização de persistência PostgreSQL/JPA/Flyway via skill `persistencia-postgresql`.
- [x] Governança, arquitetura e execução obrigatória de testes automatizados via skill `testes-backend` (JUnit 5, REST Assured, PostgreSQL e concorrência).
- [x] Banco de dados PostgreSQL com script de carga inicial completo (`import.sql`).
- [x] Autenticação, cadastro, renovação de sessão, identificação (`/auth/me`), autorização RBAC e logout integrados ao **Keycloak (OAuth 2.0 / OIDC)** via `quarkus-oidc` e `KeycloakHttpClient`, sem persistência de senhas no banco local.
- [x] CRUD completo de Drones com filtros (nome, marca, modelo, faixa de preço, câmera).
- [x] Sistema de upload e gerenciamento de múltiplas imagens por drone (até 5 fotos, marcação de foto principal e ordenação), persistidas em Object Storage S3 (`quarkus-amazon-s3` + AWS Emulator local em container) e entregues por streaming pelo backend.
- [x] CRUD de Marcas e Modelos com validação de integridade.
- [x] CRUD de Câmeras com especificações (resolução, zoom, fps, estabilização).
- [x] CRUD de Fornecedores com validação de CNPJ e endereço.
- [x] CRUD de Localidades (Estados e Cidades).
- [x] CRUD de Campanhas Promocionais com percentual e intervalo de vigência.
- [x] Gestão de Usuários: Administradores e Clientes.
- [x] Gestão de Endereços por Cliente com indicação de endereço principal.
- [x] Fluxo de alteração de senha autenticada e recuperação de senha ("Esqueci minha senha" via e-mail com código numérico aleatório de 6 dígitos gerado por `SecureRandom`, expiração em 5 minutos, invalidação de códigos anteriores e bloqueio após 5 tentativas incorretas).
- [x] Criação de Pedidos com validação de estoque, aplicação dinâmica de promoção e snapshot de entrega.
- [x] Processamento de Pagamento polimórfico `1:N` integrado ao Asaas Sandbox (PIX QR Code real e Cartão via `invoiceUrl`), filas `pagamentos.processamento` e `pagamentos.webhooks`, janela de 24h com retentativa, expiração agendada (`@Scheduled`), refund e avanço logístico (`EM_SEPARACAO` → `ENVIADO` → `ENTREGUE`).
- [x] Cancelamento de pedidos com cancelamento de pagamento e disparo assíncrono de estorno de estoque (`estoque.estorno`).
- [x] Infraestrutura de mensageria RabbitMQ + Mailpit (`compose.yaml`), publicação pós-commit (`AFTER_SUCCESS`), idempotência (`EventoProcessado`) e 7 templates HTML Qute para e-mails transacionais (`notificacoes.email`).
- [x] Infraestrutura VPS local / produção via `docker-compose.vps.yml` (rede privada isolada, Nginx como único ponto de entrada na porta `80` servindo SPA Angular + proxy `/api/*`, backend Quarkus multi-stage não-root com Flyway `%prod` e SmallRye Health, PostgreSQL 17 multi-DB `dronesDb` + `keycloak`, Keycloak 26.1 em modo produção com bootstrap idempotente de realm/client/admin, MinIO S3 persistente, RabbitMQ 4, Mailpit interno + override `docker-compose.vps.debug.yml`, scripts `setup-vps.sh`/`backup-db.sh` e guia `docs/DEPLOY_VPS_LOCAL.md`).
- [x] Infraestrutura de produção separada Azure (1 VM) + Cloudflare Pages via `docker-compose.azure.yml` (Caddy 2.9 com HTTPS automático Let's Encrypt para `*.cloudapp.azure.com`, limites JVM otimizados para `Standard_B2s`, `.env.azure.example` pré-configurado para SMTP real e Asaas Produção, `deploy/scripts/setup-azure.sh`, `frontend/public/_headers`, script `npm run build:cloudflare` com injeção segura de `NG_APP_API_URL` e guia `docs/DEPLOY_AZURE_CLOUDFLARE.md`).
- [x] Módulo de Favoritos (adicionar, remover, listar favoritos por usuário).
- [x] Módulo de Avaliações de produtos (nota de 1 a 5, comentário e snapshot do nome do cliente por produto).
- [x] Módulo de Relatórios Executivos Administrativos (`RelatorioAdminController` em `/admin/relatorios`, `@RolesAllowed("ADMIN")`): agregação SQL/JPQL em tempo real (`GET /dashboard`) com KPIs executivos e comparativo automático com período anterior, Top Drones, Faturamento por Marca, Alertas de Estoque baixo/esgotado, Vendas por UF e Promoções vigentes/agendadas; exportação de PDF executivo consolidado (Qute + OpenHTMLToPDF) e CSV por relatório tabular em UTF-8 BOM (`GET /export/pdf` e `GET /export/csv/{tipo}`).
- [x] Motor Determinístico de Cálculo de Frete (`FreteService` / `POST /frete/calcular` `@PermitAll`): cálculo por faixa de CEP/UF de destino em relação à origem configurável + peso total (`Drone.pesoDecolagem`), com modalidades `ECONOMICO` (PAC) e `EXPRESSO` (SEDEX) e frete econômico grátis automático acima do limite configurável (R$ 5.000,00).
- [x] Cupons de Desconto (`CupomController`, `CupomService`, `Cupom`, `CupomUso` e migration Flyway `V3__cupons_e_frete.sql`): CRUD administrativo (`/cupons/admin`), suporte a `PERCENTUAL`, `VALOR_FIXO` e `FRETE_GRATIS`, teto máximo, valor mínimo, vigência, limites globais e por cliente com lock pessimista `FOR UPDATE`, preservação do mínimo de cobrança no Asaas (R$ 5,00), validação em prévia (`POST /cupons/validar`), snapshot financeiro no `Pedido` (refletido também nos e-mails transacionais) e estorno automático/idempotente em cancelamentos, expirações e reembolsos.

### Frontend (Concluído)
- [x] Governança e diretrizes de desenvolvimento frontend padronizadas via skill `angular-frontend`.
- [x] Configuração inicial Angular 22, Tailwind CSS e Angular Material.
- [x] Layout Administrativo completo com menu lateral, cabeçalho e navegação.
- [x] Módulo de Autenticação: tela de Login (com atalho "Esqueci minha senha"), tela de Cadastro de Cliente (`Register`) e fluxo completo de Recuperação de Senha (`/esqueci-senha` e `/resetar-senha` com código de 6 dígitos, contagem regressiva de 5 minutos, reenvio de código e redefinição segura).
- [x] Painel Admin - Gestão de Drones: Listagem paginada, formulário reativo de criação/edição (`DroneForm`) em 5 etapas com anexação de até 5 fotos, recorte obrigatório antes da fila de envio (proporção inicial `1:1`, moldura arrastável e opções `4:3`, `16:9` e `Livre`), seleção de capa, reordenação, rotação ±90° e ajuste automático de dimensões/tamanho, prévia ao vivo da loja (`DroneLojaPreviewComponent` para Card do catálogo e Página do produto) e envio sequencial pós-cadastro com recuperação de falha parcial, além de modal de detalhes e modal de gerenciamento de imagens (`DroneImagemDialog`) também integrado ao editor de recorte e à prévia na loja.
- [x] Favicon oficial Skyline Drones (`favicon.svg`, `favicon.ico` multi-resolução e `apple-touch-icon.png`) configurado em `frontend/src/index.html` com a marca quadricóptero em `#17211b` / `#b7ee75`.
- [x] Painel Admin - Gestão de Marcas: Listagem, filtros por nome, criação e edição.
- [x] Painel Admin - Gestão de Modelos: Listagem com marca vinculada, criação e edição.
- [x] Painel Admin - Gestão de Câmeras: Listagem com especificações, criação e edição.
- [x] Painel Admin - Gestão de Fornecedores: Listagem com detalhes de contato/CNPJ, criação e edição.
- [x] Painel Admin - Gestão de Administradores: Listagem e cadastro de novos usuários administradores.
- [x] Painel Admin - Gestão de Promoções: Listagem de promoções vigentes, criação e edição com cálculo de datas.
- [x] Painel Usuário: Página de Perfil, gerenciador de endereços e alteração de senha.
- [x] Vitrine E-commerce: Página Home inicial exibindo catálogo de drones em cards com fotos, especificações e preços.
- [x] Sistema de Favoritos no E-Commerce: adicionar/remover nos cards e página paginada "Meus Favoritos" integrada ao backend.
- [x] Página de detalhes de drones com galeria de imagens, ficha técnica e favoritos integrados.
- [x] Carrinho e checkout em etapas (nov/2026): adição pelo catálogo e detalhes, quantidades limitadas ao estoque apresentado, subtotal e persistência em `localStorage`; checkout autenticado integrado ao Asaas Sandbox de forma assíncrona com polling (`GET /pedidos/{id}/pagamento-atual`), exibindo QR Code PIX / copia-e-cola nativos ou link seguro hospedado (`invoiceUrl`) para cartão, sem coletar ou armazenar dados de cartão.
- [x] Área "Meus pedidos" (`/minha-conta/pedidos`) para o cliente acompanhar status, copiar código PIX, retentar pagamento na janela de 24h em caso de recusa, sincronizar status com o Asaas e cancelar com confirmação (incluindo estorno automático quando pago).
- [x] Gestão de pedidos no Painel Admin (`/admin/pedidos`) com filtros por status, paginação, sincronização com Asaas, avanço logístico (`EM_SEPARACAO` → `ENVIADO` com código de rastreio → `ENTREGUE`) e cancelamento com confirmação.
- [x] Avaliações na página de detalhes (nov/2026): consulta pública ordenada da mais recente para a mais antiga em páginas de até 5, envio autenticado de nota de 1 a 5 e comentário de até 1000 caracteres; cada avaliação permanece associada diretamente a um drone, sem respostas ou encadeamento. A avaliação salva o snapshot do nome completo do perfil do cliente, usando `<desconhecido>` quando ausente, e exibe esse nome na listagem.
- [x] Identidade visual refinada da loja (nov/2026): tokens no `@theme` do Tailwind em `src/styles.css` (cores `ink`, `paper`, `lime`, `lime-glow`, `leaf`, `line`, `mist`; fontes `font-display` Archivo, `font-body` Roboto Flex, `font-data` JetBrains Mono), cabeçalho/rodapé do `EcommerceLayout` reescritos em utilitários Tailwind e Home transformada em landing page: hero com visor do drone em destaque (primeiro item do catálogo, dados reais), atalhos "Escolha pelo seu tipo de voo" que aplicam os filtros existentes, catálogo com barras de autonomia/alcance relativas ao maior valor listado, tabela "Compare antes de decidir" (movida depois para a página `/comparar`, ver abaixo) e chamada final. Rolagem por âncora habilitada via `withInMemoryScrolling`. Protótipo de referência no Claude Design.
- [x] Comparação de drones em página própria (`/comparar`): o cliente escolhe até 3 drones pelo botão "Comparar" dos cards do catálogo ou da página de detalhes; a seleção fica no `ComparacaoService` (signal persistido em `sessionStorage`), aparece numa barra flutuante no catálogo e num contador no cabeçalho. A página busca cada ficha por `GET /drones/{id}`, agrupa as linhas (desempenho, câmera e conectividade, controle e bateria), marca o melhor valor de cada linha numérica e retira da seleção drones que saíram do catálogo (404).
- [x] Navegação por perfil (nov/2026): `AuthService` lê `roles`, `preferred_username`/login e expiração da sessão OIDC (além de sincronizar com `GET /auth/me` e renovar via `POST /auth/refresh`) apenas para decidir a navegação; a autorização continua no backend. Painel administrativo movido para `/admin/*` com `adminGuard` (visitante → `/login?returnUrl=…`; cliente → `/minha-conta`). Área do cliente em `/minha-conta` (`dados`, `enderecos`, `seguranca`, `pedidos`) dentro do layout da loja, protegida por `authGuard`. Cabeçalho da loja com "Entrar" para visitantes, menu da conta para autenticados e atalho "Painel" só para ADMIN; o painel ganhou "Ver loja" e o link do perfil aponta para `/minha-conta`. Login sem `returnUrl` leva ADMIN para `/admin` e cliente para `/home`. URLs antigas (`/perfil`, `/enderecos`, `/drones`, `/marcas` etc.) redirecionam para as novas.
- [x] Catálogo público para visitantes (nov/2026): listagem, detalhes e recursos de leitura de drones usam `@PermitAll`; o backend adia a autenticação até uma rota protegida e o interceptor não anexa tokens armazenados nas consultas públicas do e-commerce. Assim, um token expirado/inválido não impede o carregamento da home, sem alterar a proteção das rotas administrativas.
- [x] Identidade visual do painel administrativo (nov/2026): `AdminLayout` reescrito sem `mat-sidenav`, com barra lateral escura (`bg-night`) agrupada em Catálogo, Comercial e Acesso, modo recolhido no desktop e gaveta com fundo escurecido no celular (fecha com Esc, toque no fundo ou ao navegar). Componente `AdminPageHeader` (rótulo, título, descrição e ações) usado em todas as listagens e formulários. Listagens com busca no estilo da loja, chip de filtro ativo, contador, barra de progresso e estados de carregando, erro e vazio; drones com estoque/“Esgotado” e status, promoções com situação Vigente/Agendada/Encerrada calculada pela regra de vigência. Formulários e diálogos de detalhes/imagens/confirmação com os mesmos tokens (a confirmação foca “Cancelar” por padrão). Componentes Material do painel tematizados por tokens em `src/material-theme.scss`, escopados em `.admin-shell` (tabela, campo, botão, stepper, chips, checkbox, paginador); diálogos com cantos de 20px em todo o app. Novos tokens `amber`/`danger` no `@theme` e pipe `brl` (`shared/pipes/moeda-brl.pipe.ts`, `Intl` pt-BR) para preços no painel.
- [x] Nova landing "primeiro voo" (nov/2026): apresentação contada pela rolagem em 7 cenas: chão → decolagem (cena fixa em que o drone sobe e a paisagem vira mapa) → ficha real do drone em destaque com contadores (autonomia, alcance, peso vindos da API) → tipos de voo em trilho horizontal → depoimento → três passos da compra → pouso com uma chamada para o catálogo. Movimento-assinatura: altímetro de rolagem (0 → 120 m, teto da ANAC para uso recreativo) e hélices que giram conforme a velocidade da rolagem. Fotos esperadas em `frontend/public/landing/` (lista no BRIEF); sem elas, a página usa paisagens em SVG. O depoimento é **fictício** (constante `DEPOIMENTO_FICTICIO` em `landing.ts`), por decisão do projeto acadêmico.
- [x] Linguagem da landing nas telas da loja (nov/2026): login e cadastro reescritos sobre a moldura `AuthShell` (`features/auth/auth-shell`), com foto da paisagem e frase da etapa à esquerda (faixa no topo no celular) e formulário nos tokens da loja. O login passou a mostrar erro de credencial (401/403), de conexão e da API (antes só ia para o console) e bloqueia envio duplicado; o cadastro aplica os `details` de erro 400 nos campos e, após criar a conta e entrar, segue para `destinoPadrao()` (antes ia para `/drones`, rota do admin). Novo componente `shared/components/titulo-pagina` (rótulo em JetBrains Mono, título em Archivo larga, descrição e ações) aplicado em Catálogo, Comparar, Carrinho e Favoritos. No celular, os filtros do catálogo ficam recolhidos ("Mostrar") para que título e drones apareçam na primeira tela; no desktop o painel continua sempre aberto. Os overrides Material do painel (`material-theme.scss`) passaram a valer também em `.storefront`, então Minha conta (perfil, endereços, senha) usa campos e botões nos tokens da loja, com cartões Material planos; os títulos internos dessas páginas viraram `h2` em Archivo (o `h1` é o "Olá, …" da casca). Ações principais da loja (carrinho em Detalhes, Favoritos, avaliações) trocaram o verde-folha por `ink`, como na landing; Detalhes ganhou nome do produto e títulos de seção em Archivo, preço em JetBrains Mono e o desenho do drone da marca quando não há foto (também nos cards de Favoritos).
- [x] Correção de renderização sem Zone.js (nov/2026): o app roda em modo *zoneless* (sem `provideZoneChangeDetection`), então respostas HTTP não redesenham a tela sozinhas. Os diálogos de detalhes (drone, marca, modelo, câmera, fornecedor e promoção), as listagens do painel e o e-mail do rodapé do painel passaram a chamar `ChangeDetectorRef.markForCheck()` ao fim de cada requisição. Isso também corrige a condição invertida `@if (!carregando)` dos diálogos de drone, fornecedor e promoção, que só “funcionava” porque a tela nunca era atualizada. Ao escrever novas telas, use signals ou `markForCheck()` para estado alterado em `subscribe`.
- [x] Direção de motion editorial, micro-interações e drone 3D na landing (nov/2026): tokens de atmosfera e elevação em duas camadas (`--shadow-card`, `--shadow-lift`, `--shadow-floating`, `.surface-grid-dark`, `.surface-grain`, `.tilt-glare`) em `src/styles.css`; transições suaves entre rotas via `withViewTransitions` em `app.config.ts` com respeito a `prefers-reduced-motion` e roteamento de foco acessível; camada modular `shared/motion/` com `SmoothScrollService` (Lenis sob demanda via import dinâmico apenas na landing), diretivas zero-dependência `appMagnetic` e `appTilt` (desligadas em touch e `prefers-reduced-motion`, dormindo em repouso), e GSAP (`ScrollTrigger` + `SplitText`) carregado dinamicamente na landing para revelação por máscara de linhas (0 bytes adicionados ao bundle inicial); drone 3D animado via `Drone3dRigComponent` (`public/landing/drone-3d-body.webp`, 39 KB + 4 rotores independentes em perspectiva 3D com pás de carbono giratórias, contra-rotação real, cross-fade para motion-blur/disco aerodinâmico em alta rotação e LEDs dianteiros ativos) substituindo o SVG nas cenas de chão e decolagem com flutuação, inclinação aerodinâmica por velocidade de rolagem e sombra dinâmica de altitude; otimização das demais fotos da landing para WebP (redução de ~4,3 MB para ~448 KB), priorização de carregamento (`fetchpriority="high"` no LCP e `loading="lazy"` abaixo da dobra) e carregamento sob demanda (`loadComponent`) das rotas administrativas e secundárias em `app.routes.ts` (reduzindo o bundle inicial de 1,51 MB para 864 kB raw / 202 kB transfer).
- [x] Refinamento de responsividade mobile da loja (nov/2026): `viewport-fit=cover`, `scroll-padding-top`/`bottom` com `safe-area-inset`, tipografia fluida com `clamp()` + `text-wrap: balance/pretty` e alvos de toque `>= 44px` sob `@media (pointer: coarse)`; cabeçalho mobile enxugado de ~176px (3 linhas) para ~64px (1 linha) com menu expansível acessível (`#mobile-store-drawer`) e barra de busca sob demanda (ambos fecham com `Esc` e ao navegar); landing adaptada ao mobile com atributo `data-fx-mobile-livre` no `FxScroll` (trilho horizontal dos tipos de voo em swipe nativo com `scroll-snap` e passos da compra empilhados sem corte vertical, cenas fixas em `dvh`, e altímetro ancorado no topo direito abaixo do cabeçalho sem colidir com frases ou CTAs); catálogo com atalhos de voo em faixa horizontal rolável e barra de comparação compacta com `safe-area`; comparação (`/comparar`) com primeira coluna fixa (`position: sticky`) e região rolável por teclado (`tabindex="0"`); carrinho (`/carrinho`) com cards horizontais compactos (`88px` de miniatura no celular) e botões de checkout empilhados; detalhes (`/drone-info/:id`), favoritos (`/favoritos`), minha conta (`/minha-conta`) e `AuthShell` ajustados para viewports a partir de `360px`.
- [x] Estabilização zoneless, acessibilidade WCAG 2.1 AA e suíte completa de testes do painel administrativo (nov/2026): cobertura de `ChangeDetectorRef.markForCheck()` e encerramento de assinaturas via `DestroyRef` + `takeUntilDestroyed` nos formulários e listagens de `features/admin/components/` (`administrador-form`, `admnistrador-list`, `camera-form`, `camera-list`, `drone-form`, `drone-list`, `fornecedor-form`, `fornecedor-list`, `perfil-page` e `promocao-form`); proteção contra envio duplicado (`salvando`), busca de drones em `PromocaoForm` com `debounceTime(250)` + `switchMap` e diálogo de confirmação antes da exclusão; ajustes de contraste em botões desabilitados e semântica ARIA (`role="status"`, `role="alert"`, `aria-busy`, `aria-hidden`); reescrita e correção das 10 suítes Vitest administrativas com mocks tipados e sem dependência de `@angular/animations` (38/38 arquivos e 189/189 testes aprovados).
- [x] Auditoria e correções de UX/UI e acessibilidade WCAG 2.1 AA (dez/2026): inclusão do campo `possuiCamera` e navegação orientada a etapas (`stepControls` + atalho de pendências) em `DroneForm`; correção de contraste de foco (`--color-leaf`), placeholders (`--color-placeholder`) e estrelas de avaliação (`--color-amber-ink` + `role="img"`); correção global da sobreposição entre `<mat-label>` flutuante e `::placeholder` nos campos Material (`.mat-mdc-form-field-hide-placeholder` em `material-theme.scss` e `:not(.mat-mdc-input-element)` em `styles.css`); isolamento `aria-live="off"` no cronômetro de `ResetarSenha`; substituição do loop contínuo de `requestAnimationFrame` em `Landing` por atualização sob demanda com auto-cancelamento em repouso; paginação e busca textual unificada server-side (`termo` em `GET /drones`) em `Home`; filtro server-side de status (`status` em `GET /pedidos/admin`) em `PedidoList`; exposição de `droneNome` em `ItemPedidoResponseDTO` com link em `MeusPedidos`; exposição e exibição de preço promocional vigente (`precoPromocional`, `percentualDesconto`, `nomePromocao`) na vitrine, detalhes, favoritos e carrinho; hierarquia `<h1>` nas subpáginas de `/minha-conta/*` e remoção de `<main>` duplicado em `DroneInfo`; descoberta de "Meus pedidos" no menu da conta, drawer mobile e rodapé; integração de `/favoritos` na casca `MinhaConta` (exibindo o mesmo menu lateral com destaque ativo e `authGuard`); unificação de copy de pagamento para Asaas (PIX/Cartão); feedback `aria-live` na cópia PIX e contenção horizontal (`grid-cols-1`, `min-w-0`, `break-all` no copia-e-cola e `overflow-x-clip`) em `MeusPedidos`/`MinhaConta`; alvos de toque `>= 44px` e `cdkTrapFocus` + restauração de foco em drawers e popover; fallback de imagem quebrada e botão "Adicionar ao carrinho" em `Favoritos`; retentativa inline em `Carrinho`; toggles de visualização de senha no Auth; skeletons de carregamento e `aria-hidden="true"` em ícones decorativos.
- [x] Dashboard Administrativo de Estatísticas e Relatórios (`/admin/dashboard`, dez/2026): nova página inicial do painel `/admin` sob o grupo "Visão Geral" da sidebar (`AdminLayoutComponent`), carregada sob demanda com gráficos **Chart.js** tree-shaken (`ChartCanvasComponent`), presets de período (`7D`, `30D`, `90D`, `12M`, `ALL`) + intervalo personalizado, ajuste dinâmico de limite de estoque baixo, 5 KPIs com comparativo de período anterior, Top 5 Drones, Faturamento por Marca, Alertas de Estoque acionáveis, Vendas por UF, Promoções vigentes/agendadas, exportação de PDF executivo consolidado + CSV individual por seção e drill-down direto para `/admin/pedidos?status=PAGO` (com suporte a `?status=` em `PedidoList`), `/admin/drones/:id/edit` e `/admin/promocoes/:id/edit`.
- [x] Simulador de Frete, Checkout com Frete/Cupons e CRUD Admin de Cupons (dez/2026): componente reutilizável `FreteSimuladorComponent` na página de detalhes (`/drone-info/:id`) e no Carrinho (`/carrinho`, inclusive para visitantes com endpoint público liberado no `AuthInterceptor`); seleção de modalidade (`ECONOMICO` / `EXPRESSO`) por endereço no checkout, aplicação/remoção e revalidação automática de cupom no Resumo, detalhamento de subtotal/desconto/frete em `MeusPedidos` e `PedidoList`, além do CRUD completo de cupons no painel (`/admin/cupons`).
- [x] Checkout guiado por etapas (dez/2026): o Carrinho apresenta progresso visual entre Carrinho, Dados pessoais, Endereço e Pagamento; clientes de primeira compra recebem uma etapa explícita com checklist de nome completo, CPF e telefone pendentes, além de orientação direta para cadastrar o endereço antes de seguir ao pagamento.
- [x] Validação frontend alinhada ao backend (dez/2026): todos os formulários reativos do frontend aplicam os padrões, tamanhos, tipos numéricos e regras obrigatórias dos DTOs Quarkus, exibindo mensagens específicas antes do envio à API.
- [x] Nome completo alfabético e validação de e-mail (dez/2026): o campo `nomeCompleto` aceita apenas letras Unicode e espaços no frontend e no backend, e os formulários de e-mail aplicam validação de formato tanto no Angular quanto nos DTOs Quarkus.
- [x] Login alfabético no cadastro (dez/2026): o campo `login` do cadastro público aceita apenas letras Unicode, com validação equivalente no Angular e no DTO `ClienteRequestSimplesDTO`.
- [x] Carrinho isolado por usuário, confirmação visual e drawer lateral (dez/2026): o carrinho persistido no navegador é separado por login, evitando acesso cruzado entre usuários no mesmo navegador; botões de adicionar mudam de cor e exibem "Adicionado no carrinho", e cada nova adição abre um drawer à direita com itens, quantidade, remoção, total e atalho para `/carrinho`, desfocando o restante da tela.
- [x] Modo Dark Ativável — Paleta **Skyline Night** (dez/2026): `ThemeService` com Signals + toggle de 1 clique (`ThemeToggleComponent`) no cabeçalho da loja, drawer mobile, barra lateral/mobile do painel admin e telas de autenticação; preferência inicial via `prefers-color-scheme`, persistência em `localStorage` e script anti-flash em `index.html`; adaptação completa de tokens em `styles.css`, `material-theme.scss`, `Landing`, `AuthShell`, proteção `.pix-qr-box` em fundo branco e gráficos Chart.js do Dashboard.
- [x] Ordenação server-side de drones no painel (dez/2026): a listagem administrativa permite ordenar por ID, valor ou marca em ordem crescente/decrescente; o frontend envia `ordenarPor` e `direcao` ao endpoint `GET /drones/admin`, e o backend aplica a ordenação no banco antes da paginação.

---

## 6. Pendências e Próximos Passos (Roadmap)

### Frontend E-Commerce (Área Pública e do Cliente)
1. **Landing**: trocar o depoimento fictício (`DEPOIMENTO_FICTICIO` em `landing.ts`) por avaliação real quando houver curadoria. A curadoria de avaliações em destaque pelo admin (campo `destaque`, até 3) foi discutida e **adiada**.
2. **Refinamento visual nas telas de Minha Conta**: os formulários de Minha conta (`PerfilPage`, `EnderecosPage`, `AlterarSenhaPage`) ainda usam a estrutura Material original (campos com ícones, cartão "Segurança da conta") e podem ser simplificados (os componentes seguem em `features/admin/components` e podem migrar para `features/ecommerce`).
3. **Cadastro de endereço no Checkout**: permitir cadastrar um novo endereço de entrega diretamente durante o fluxo do carrinho/checkout (melhoria opcional).

### Backend (Melhorias Futuras)
1. **Storage de Produção para Imagens (Provisionamento Cloud)**:
   - Migração para S3 já implementada no código via `quarkus-amazon-s3` com AWS Emulator em desenvolvimento; resta provisionar bucket e credenciais IAM reais para ambiente produtivo.
2. **Ampliação da Cobertura de Testes Automatizados**:
   - Testes unitários e de integração adicionais para fluxos de checkout, concorrência de estoque e transações de pagamento.
