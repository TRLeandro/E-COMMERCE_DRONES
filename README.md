# E-Commerce de Drones

Plataforma completa de comércio eletrônico para venda e gestão de drones de alta performance, sensores ópticos de precisão e acessórios, projetada para atender tanto criadores de conteúdo e entusiastas quanto empresas e operadores industriais.

---

## Por que

O mercado de drones de alta tecnologia demanda especificações técnicas aprofundadas (sensores, câmeras acopladas, autonomia de bateria, alcance e teto de serviço), compatibilidade rigorosa entre fabricantes e modelos, além de uma logística de entrega e estoque extremamente confiável. 

Em plataformas de comércio eletrônico generalistas, os compradores frequentemente sofrem com a carência de informações técnicas confiáveis, ausência de suporte visual aprofundado e risco de compras incompatíveis. Do lado do lojista, a gestão manual de estoque e as inconsistências fiscais por alterações de endereço posteriores à compra geram gargalos operacionais.

Este projeto resolve esses problemas entregando:
- **Para os Clientes**: Experiência de compra especializada, com catálogo técnico minucioso, galeria com até 5 imagens por equipamento, favoritos, avaliações reais de outros pilotos, múltiplos endereços com definição de endereço principal e checkout seguro com cálculo de promoções ativas e suporte a PIX e Cartão de Crédito.
- **Para os Administradores**: Painel de controle completo para governança de marcas e modelos (garantindo integridade de catálogo), gestão de fornecedores homologados, campanhas promocionais temporais e controle de estoque atômico com baixa na compra e estorno automático em cancelamentos.

---

## Funcionalidades

- **Landing "Primeiro Voo" & Catálogo Especializado**: Página de apresentação em `/` com render 3D interativo e motor de rolagem dedicado, além de vitrine paginada em `/home` com filtros combináveis (nome, marca, modelo, câmera, autonomia, alcance, recursos e faixa de preço) e galeria de até 5 imagens em S3 por produto.
- **Comparador de Drones (`/comparar`)**: Seleção de até 3 modelos para comparação técnica lado a lado com destaque automático do melhor valor por especificação.
- **Gestão Administrativa Completa (`/admin`)**: CRUDs protegidos com validação de integridade referencial para Drones, Câmeras, Marcas, Modelos, Fornecedores, Promoções, Administradores e gestão logística de Pedidos (`/admin/pedidos`).
- **Campanhas Promocionais Dinâmicas**: Cadastro de promoções com percentual de desconto e período de vigência, refletindo automaticamente no cálculo de preços do pedido.
- **Controle Atômico e Estorno Assíncrono de Estoque**: Reserva e baixa imediata de estoque com lock pessimista ordenado na criação do pedido (`FOR UPDATE`) e estorno assíncrono idempotente via RabbitMQ (`estoque.estorno`) em cancelamentos ou expirações.
- **Snapshot Imutável de Endereço**: Gravação estática dos dados de entrega no ato do fechamento do pedido, protegendo o histórico fiscal e logístico contra edições cadastrais posteriores do cliente.
- **Pagamentos Polimórficos 1:N com Asaas Sandbox**: Cobrança 100% assíncrona via fila `pagamentos.processamento` suportando PIX (QR Code + copia-e-cola) e Cartão de Crédito (link seguro hospedado `invoiceUrl`), webhooks assinados (`pagamentos.webhooks`), janela de 24h com retentativa, expiração automática via Scheduler e estorno financeiro (`refund`).
- **Ciclo Logístico & Área do Cliente (`/minha-conta/pedidos`)**: Acompanhamento de pedidos (`PENDENTE`, `PAGO`, `EM_SEPARACAO`, `ENVIADO` com código de rastreio, `ENTREGUE` e `CANCELADO`), sincronização com Asaas e cancelamento antes do envio.
- **Notificações Transacionais HTML (Qute + Mailer)**: 7 fluxos de e-mail em identidade visual Skyline Drones enviados pós-commit via RabbitMQ (`notificacoes.email`), capturados pelo Mailpit em desenvolvimento.
- **Autenticação, OIDC e Recuperação de Senha (Keycloak)**: Integração com **Keycloak 26** (Realm `drones`, Client `drones-backend`, papéis `ADMIN` e `CLIENTE`) intermediada pelo backend (`quarkus-oidc`), mais recuperação de senha pública via código de 6 dígitos (`SecureRandom`, validade de 5 min, máx. 5 tentativas).
- **Experiência do Usuário (Cliente)**: Lista de favoritos (`/favoritos`), avaliações com nota (1 a 5 estrelas) e comentário, comparador, carrinho persistido e gerenciador de múltiplos endereços.

---

## Tecnologias

### Backend
- **Linguagem & Runtime**: [Java 25](https://openjdk.org/)
- **Framework Principal**: [Quarkus 3.32.4](https://quarkus.io/) (Supersonic Subatomic Java)
- **Persistência & ORM**: Hibernate ORM com Panache e PostgreSQL JDBC Driver
- **Camada REST & Validação**: Quarkus REST (Jackson), Hibernate Validator com `@CNPJ`, RFC 7807 `ProblemDetail` e SmallRye OpenAPI (Swagger UI)
- **Segurança & IAM**: **Keycloak 26** (OAuth 2.0 / OpenID Connect) validado com `quarkus-oidc` e integração via backend (`KeycloakHttpClient`)
- **Mensageria & Resiliência**: **RabbitMQ 4** via SmallRye Reactive Messaging (`quarkus-messaging-rabbitmq`), SmallRye Fault Tolerance (`@Retry`, Dead Letter Exchange `drones.dlx`) e idempotência (`EventoProcessado`)
- **Gateway de Pagamento**: **Asaas API v3 Sandbox** (`AsaasHttpClient`) com webhooks assíncronos e estorno real
- **Comunicação & Tarefas**: Quarkus Mailer + **Quarkus Qute** (templates HTML) + **Mailpit** em dev e Quarkus Scheduler (`PedidoExpiracaoScheduler`)
- **Testes**: JUnit 5, RestAssured, Mockito e Quarkus Security Test

### Frontend
- **Framework SPA**: [Angular 22](https://angular.dev/) (Standalone Components, Signals, Zoneless e blocos `@if`, `@for`, `@switch`)
- **Linguagem**: [TypeScript ~6.0](https://www.typescriptlang.org/)
- **Componentes de UI**: Angular Material 22 & Angular CDK (tabelas, modais, formulários reativos e paginação)
- **Estilização & Motion**: Tailwind CSS 4 + tokens `@theme` + GSAP 3.15 e Lenis 1.3 (carregados sob demanda apenas na landing `/`)
- **Gerenciamento Assíncrono**: RxJS 7.8 e Signals reativos
- **Testes**: Vitest 4 com JSDOM

### Banco de Dados & Infraestrutura
- **Banco de Dados**: [PostgreSQL 16](https://www.postgresql.org/)
- **Armazenamento de Imagens (S3 Local)**: [AWS Emulator](https://github.com/aws/aws-emulator) em container via Compose (`compose.yaml`, porta `9297` HTTPS), integrado ao backend com `quarkus-amazon-s3`
- **Orquestração Local (`compose.yaml`)**: `aws-emulator`, `keycloak`, `rabbitmq` e `mailpit`
- **Carga Inicial**: Script SQL de semente de dados (`backend/src/main/resources/import.sql`)

---

## Como Executar

### Pré-requisitos
- **Java 25** (JDK) instalado e configurado no `PATH`.
- **Node.js** (versão 20+) e **npm** instalados.
- **PostgreSQL** instalado localmente ou via **Docker**.
- **Podman** ou **Docker** com Compose para executar os serviços de apoio (`aws-emulator`, `keycloak`, `rabbitmq` e `mailpit`).

---

### 1. Banco de Dados (PostgreSQL) e Serviços de Apoio (`compose.yaml`)

Certifique-se de que o PostgreSQL esteja em execução na porta `5432` com uma base de dados chamada `dronesDb`.

**Subir os containers de apoio (AWS Emulator S3, Keycloak, RabbitMQ e Mailpit):**
```bash
podman compose up -d --build
# ou, com Docker:
docker compose up -d --build
```
> O emulador S3 mantém buckets e objetos em memória RAM e gera o truststore TLS local em `./.aws-emulator/9297/truststore.p12`. O Keycloak importa automaticamente `docker/keycloak/realm-drones.json` com os papéis `ADMIN` e `CLIENTE`, client `drones-backend` e usuários semente (`rhuan` / `123456` e `cliente` / `123456`). Inicie os containers antes de rodar o backend em modo desenvolvimento.

| Serviço | Porta / URL Local | Credenciais / Observações |
| :--- | :--- | :--- |
| Frontend Angular | `http://localhost:4200` | SPA principal (`npm start`) |
| Backend Quarkus + Swagger | `http://localhost:8080` / `/q/swagger-ui/` | API REST (`./mvnw quarkus:dev`) |
| Keycloak (IAM) | `http://localhost:8180` | Admin console: `admin` / `admin`; Realm `drones` |
| RabbitMQ Management | `http://localhost:15672` (AMQP `5672`) | Usuário `drones` / senha `drones123` |
| Mailpit Web UI | `http://localhost:8025` (SMTP `1025`) | Captura todos os e-mails HTML em `%dev` |
| AWS Emulator (S3) | `https://127.0.0.1:9297` | Credenciais `emulator` / `emulator`; bucket `drones-imagens` |
| PostgreSQL | `localhost:5432/dronesDb` | Usuário `postgres` / senha `123456` |

**Opção via Docker para o PostgreSQL:**
```bash
docker run --name postgres-drones \
  -e POSTGRES_DB=dronesDb \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=123456 \
  -p 5432:5432 \
  -d postgres:16-alpine
```

Caso utilize PostgreSQL local, certifique-se de que o usuário seja `postgres`, a senha `123456` e a base `dronesDb` (ou configure os parâmetros correspondentes em `backend/src/main/resources/application.properties`).

---

### 2. Backend (Quarkus)

Opcionalmente, exporte as variáveis do Asaas Sandbox no shell caso vá testar cobranças reais no checkout (nunca faça commit de chaves reais):

```bash
export ASAAS_API_KEY='<sua-chave-api-asaas-sandbox>'
export ASAAS_WEBHOOK_TOKEN='dev-asaas-webhook-token'
```

No diretório raiz do projeto, navegue até a pasta `backend` e inicie o modo de desenvolvimento:

```bash
cd backend
./mvnw quarkus:dev
```

- A API REST estará acessível em: `http://localhost:8080`
- O Swagger UI / OpenAPI estará acessível em: `http://localhost:8080/q/swagger-ui/`
- Na inicialização, o banco de dados é inicializado automaticamente com os dados do script `import.sql`.

---

### 3. Frontend (Angular)

Em outro terminal, a partir da raiz do projeto, navegue até a pasta `frontend`, instale as dependências e inicie o servidor:

```bash
cd frontend
npm install
npm start
```

- O frontend estará disponível em: `http://localhost:4200`

---

## Documentação do Projeto

- [Contexto, Arquitetura e Estado Atual (`docs/CONTEXTO_PROJETO.md`)](docs/CONTEXTO_PROJETO.md)
- [Regras de Negócio e Fluxos (`docs/REGRAS_NEGOCIO.md`)](docs/REGRAS_NEGOCIO.md)
- [Diagrama de Classes UML (`docs/modelo.plantuml`)](docs/modelo.plantuml)
- [Documentação do Backend (`backend/README.md`)](backend/README.md) e [Diretrizes Backend (`backend/AGENTS.md`)](backend/AGENTS.md)
- [Documentação do Frontend (`frontend/README.md`)](frontend/README.md) e [Diretrizes Frontend (`frontend/AGENTS.md`)](frontend/AGENTS.md)
- [Contrato de Respostas HTTP (`frontend/docs/backend-response.md`)](frontend/docs/backend-response.md)
- [Visão de Produto (`PRODUCT.md`)](PRODUCT.md)

---

## Testes

### Executando Testes do Backend

Os testes unitários e de integração do backend são executados via Maven:

```bash
cd backend
./mvnw test
```

### Executando Testes do Frontend

A suíte de testes do frontend utiliza Vitest integrado ao Angular CLI:

```bash
cd frontend
npm test
```

---

## Como a IA foi Utilizada

A inteligência artificial foi empregada de forma **estritamente operacional e de suporte ao desenvolvimento**. A dupla de desenvolvedores manteve total controle sobre a concepção arquitetural: fomos nós que modelamos as entidades e relacionamentos do domínio no backend, definimos os contratos de API e idealizamos a experiência de uso e o design visual do frontend.

- **Onde a IA ajudou**:
  - Serviu como um acelerador de código para materializar a arquitetura planejada, agilizando a criação de classes repetitivas e componentes já estruturados pela equipe (entidades JPA, repositórios Panache, DTOs Records, Mappers, Resources REST e componentes standalone em Angular 22).
  - Auxiliou na padronização de documentação técnica viva e diagramas PlantUML a partir das decisões tomadas pela dupla.
- **Onde a IA errou / alucinou**:
  - **Inclusão de propriedades redundantes**: A IA insistiu na criação de campos desnecessários e duplicados nos modelos e DTOs, como manter `marcaId` e `modeloId` mesmo quando o objeto associado e seu mapeamento relacional já supriam a necessidade de forma limpa.
  - **Inconsistências de ecossistema**: Em alguns momentos gerou sugestões com sintaxes legadas ou incompatíveis com as novidades do Angular 22 e Quarkus com Java 25.
- **O que foi alterado e corrigido manualmente**:
  - Refatoração minuciosa de DTOs e modelos para eliminar os campos redundantes (`marcaId`/`modeloId`) em prol de uma modelagem enxuta e coesa.
  - Correção manual de layouts, validações de negócio (como checagem de vínculo entre Marca e Modelo) e resolução de conflitos de merge na consolidação do monorepo.

---

## O que Aprendemos

O desenvolvimento deste e-commerce trouxe lições técnicas e de engenharia de software fundamentais para a equipe:

1. **Decisão Arquitetural do Quarkus + Java 25**:
   - Optar por Quarkus ao invés do clássico ecossistema Spring Boot provou ser um acerto técnico expressivo: inicialização instantânea, baixo consumo de memória, facilidade de live reload no modo de desenvolvimento e integração nativa com Hibernate Panache.
2. **Isolamento de Contratos e Integridade de Domínio**:
   - A separação rigorosa entre Entidades JPA e DTOs (Records) evitou acoplamento da API ao banco de dados e vazamento de dados sensíveis.
   - A técnica de **snapshot imutável de endereço no momento da compra** foi um aprendizado prático crucial: alterar o cadastro de endereços do cliente não pode, sob hipótese alguma, alterar os registros de entregas de pedidos antigos.
3. **Desafios de Integração em Monorepo**:
   - Integrar os repositórios de backend e frontend em um único monorepo após ciclos de desenvolvimento paralelo exigiu atenção redobrada na resolução de conflitos de merge e no alinhamento contínuo dos contratos HTTP.
4. **O que Faríamos Diferente**:
   - **TDD (Test-Driven Development) desde o primeiro dia**: Teríamos estruturado a suíte de testes automatizados (unitários e de integração) logo no início das primeiras entidades e endpoints, economizando tempo em validações manuais e prevenindo regressões.
   - **Monorepo planejado desde a concepção**: Adotar a estrutura monorepo desde o pontapé inicial do projeto teria evitado retrabalho na consolidação de branches, configurações de ambiente e merges de repositórios separados.
