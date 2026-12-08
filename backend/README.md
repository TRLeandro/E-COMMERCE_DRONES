# Backend — E-Commerce de Drones (Skyline Drones)

API REST corporativa do **E-Commerce de Drones**, construída com **Quarkus 3.32.4** e **Java 25**, responsável pelo catálogo técnico de drones, câmeras, marcas, modelos e fornecedores, gestão de estoque e promoções, autenticação OIDC via Keycloak, checkout assíncrono integrado ao Asaas Sandbox, mensageria RabbitMQ pós-commit, notificações HTML via Qute + Mailer, armazenamento de imagens em S3 e expiração automática de pedidos.

---

## Stack Tecnológica

- **Linguagem & Runtime**: Java 25 (OpenJDK)
- **Framework**: Quarkus `3.32.4` (`quarkus-rest`, `quarkus-rest-jackson`, `quarkus-smallrye-openapi`)
- **Persistência**: Hibernate ORM com Panache (`quarkus-hibernate-orm-panache`) e PostgreSQL (`quarkus-jdbc-postgresql`)
- **Validação**: Hibernate Validator (`quarkus-hibernate-validator` com Bean Validation e `@CNPJ`)
- **Segurança & IAM**: Keycloak 26 (`realm: drones`, `client: drones-backend`) via `quarkus-oidc` e `KeycloakHttpClient` (nenhuma senha armazenada no PostgreSQL)
- **Mensageria & Resiliência**: RabbitMQ 4 via SmallRye Reactive Messaging (`quarkus-messaging-rabbitmq`) + SmallRye Fault Tolerance (`@Retry`, Dead Letter Exchange `drones.dlx` e idempotência via `EventoProcessado`)
- **E-mails Transacionais**: `quarkus-mailer` + `quarkus-qute` (8 templates HTML em `src/main/resources/templates/emails/`), **Mailpit** em `%dev` e SMTP em `%prod`
- **Gateway de Pagamento**: Asaas API v3 Sandbox (`AsaasHttpClient`) para cobranças `PIX` (QR Code + copia-e-cola) e `CREDIT_CARD` (`invoiceUrl` hospedado), webhooks assíncronos e estorno (`refund`)
- **Object Storage**: `quarkus-amazon-s3` + AWS SDK v2 (`S3DroneImageStorage`), apontando para **AWS Emulator** em `%dev` e `InMemoryDroneImageStorage` em `%test`
- **Agendamento**: `quarkus-scheduler` (`PedidoExpiracaoScheduler`) para expiração automática de pedidos pendentes após 24h
- **Testes**: JUnit 5, REST Assured, Mockito e Quarkus Test Security

---

## Estrutura de Pacotes (`src/main/java/drones/`)

```text
src/main/
├── java/drones/
│   ├── dto/            # Java Records de entrada/saída (*RequestDTO, *ResponseDTO, PageResponse<T>)
│   ├── exception/      # ProblemDetail (RFC 7807), ValidationException, UnauthorizedException e mappers/
│   ├── mapper/         # Mappers estáticos puros (Entidade <-> DTO / e-mail)
│   ├── messaging/      # Mensageria pós-commit: event/, publisher/, dto/, consumer/
│   ├── model/          # Entidades JPA: drones/, fornecedor/, messaging/, pedido/, promocao/, usuario/
│   ├── repository/     # PanacheRepository<T> com queries parametrizadas e locks
│   ├── resources/      # Controllers REST JAX-RS (*Controller.java)
│   └── services/       # Regras de negócio (*ServiceInterface e *Service) + clientes HTTP
└── resources/
    ├── application.properties
    ├── import.sql                  # Seed inicial de dados
    └── templates/emails/           # base.html + 7 templates de e-mail transacional Qute
```

---

## Pré-requisitos e Infraestrutura Local

- **JDK 25** e Maven Wrapper (`./mvnw`)
- **PostgreSQL 16** na porta `5432`, banco `dronesDb` (`postgres` / `123456` por padrão)
- **Containers via Compose** (na raiz do repositório, `compose.yaml`):
  - `aws-emulator` (`127.0.0.1:9297` HTTPS — S3 local; gera truststore em `../.aws-emulator/9297/truststore.p12`)
  - `keycloak` (`127.0.0.1:8180` — Realm `drones`, importa `docker/keycloak/realm-drones.json`)
  - `rabbitmq` (`127.0.0.1:5672` AMQP / `127.0.0.1:15672` Management — `drones` / `drones123`)
  - `mailpit` (`127.0.0.1:1025` SMTP / `127.0.0.1:8025` Web UI)

Suba os serviços de apoio a partir da raiz do monorepo antes de iniciar o backend:

```bash
podman compose up -d --build
# ou: docker compose up -d --build
```

---

## Variáveis de Ambiente

> **Segurança:** Nunca armazene chaves reais ou tokens de produção em arquivos versionados. Defina segredos apenas via variáveis de ambiente locais.

| Variável | Descrição | Valor Padrão (`%dev`) |
| :--- | :--- | :--- |
| `KEYCLOAK_SERVER_URL` | URL base do Keycloak | `http://localhost:8180` |
| `KEYCLOAK_REALM` | Realm OIDC utilizado pela API | `drones` |
| `KEYCLOAK_CLIENT_ID` | Client confidencial no Keycloak | `drones-backend` |
| `KEYCLOAK_CLIENT_SECRET` | Secret do client OIDC | `drones-backend-dev-secret` |
| `APP_FRONTEND_URL` | URL base do frontend (links em e-mails) | `http://localhost:4200` |
| `MAILER_HOST` | Host SMTP | `127.0.0.1` |
| `MAILER_PORT` | Porta SMTP | `1025` |
| `MAILER_START_TLS` | Modo TLS do Mailer | `DISABLED` |
| `MAILER_FROM` | Remetente padrão dos e-mails | `Skyline Drones <no-reply@skylinedrones.com.br>` |
| `MAILER_USERNAME` / `MAILER_PASSWORD` | Credenciais SMTP em `%prod` | _(vazio em `%dev`)_ |
| `RABBITMQ_HOST` / `RABBITMQ_PORT` | Endereço e porta AMQP do RabbitMQ | `127.0.0.1` / `5672` |
| `RABBITMQ_USER` / `RABBITMQ_PASSWORD` | Credenciais RabbitMQ | `drones` / `drones123` |
| `ASAAS_BASE_URL` | URL base da API Asaas v3 | `https://api-sandbox.asaas.com/v3` |
| `ASAAS_API_KEY` | Chave de API do Asaas Sandbox | _(obrigatória via env para cobranças reais)_ |
| `ASAAS_WEBHOOK_TOKEN` | Token esperado em `asaas-access-token` | `dev-asaas-webhook-token` |
| `APP_PEDIDOS_EXPIRACAO_CRON` | Expressão cron do scheduler de expiração | `0 */5 * * * ?` |
| `APP_S3_BUCKET` | Nome do bucket S3 para imagens | `drones-imagens` |
| `AWS_REGION` | Região S3 | `us-east-1` |
| `S3_ENDPOINT_URL` | Endpoint S3 em `%dev` | `https://127.0.0.1:9297` |
| `S3_PATH_STYLE_ACCESS` | Acesso path-style no S3 | `true` |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Credenciais S3 em `%dev` | `emulator` / `emulator` |
| `AWS_EMULATOR_TRUSTSTORE` | Caminho do truststore PKCS12 | `../.aws-emulator/9297/truststore.p12` |
| `AWS_EMULATOR_TRUSTSTORE_PASSWORD` | Senha do truststore PKCS12 | `changeit` |

Exemplo de exportação segura antes de subir em desenvolvimento com Asaas Sandbox:

```bash
export ASAAS_API_KEY='<sua-chave-api-asaas-sandbox>'
export ASAAS_WEBHOOK_TOKEN='dev-asaas-webhook-token'
```

---

## Como Executar e Testar

```bash
# Modo desenvolvimento com live reload (porta 8080)
./mvnw quarkus:dev

# Compilar e validar Java 25
./mvnw compile

# Executar toda a suíte de testes (perfil %test)
./mvnw test

# Executar uma classe de teste específica
./mvnw test -Dtest=RecuperacaoSenhaResourceTest

# Verificação completa
./mvnw verify
```

- **Swagger UI / OpenAPI** (em dev): `http://localhost:8080/q/swagger-ui/`
- **Perfil `%test` independente de containers**: desabilita discovery OIDC externo (`quarkus.oidc.tenant-enabled=false`), desativa scheduler (`quarkus.scheduler.enabled=false`), usa `quarkus.mailer.mock=true`, substitui S3 por `InMemoryDroneImageStorage` e troca os conectores RabbitMQ pelo `smallrye-in-memory`.

---

## Principais Grupos de Endpoints REST

| Grupo | Caminho Base | Responsabilidade |
| :--- | :--- | :--- |
| Autenticação | `/auth` | `POST /login`, `POST /refresh`, `GET /me`, `POST /logout` |
| Clientes & Endereços | `/clientes` | Cadastro público, perfil, senha, recuperação de senha (`/esqueci-senha`, `/resetar-senha`) e endereços |
| Administradores | `/usuarios/admin` | Listagem, busca, criação e desativação de admins (`ADMIN`) |
| Drones & Imagens | `/drones` | Vitrine pública com filtros (`@PermitAll`), streaming S3 (`/imagens/{imagemId}/arquivo`) e CRUD/upload admin |
| Catálogo Auxiliar | `/marcas`, `/modelos`, `/cameras` | Gestão e consultas de marcas, modelos (vinculados à marca) e câmeras |
| Fornecedores | `/fornecedores` | CRUD e busca de fornecedores com validação de `@CNPJ` |
| Promoções | `/promocoes` | CRUD de campanhas promocionais com percentual e vigência |
| Favoritos & Avaliações | `/favoritos`, `/avaliacoes` | Lista de desejos do cliente e avaliações (1–5 estrelas, página de até 5 itens) |
| Pedidos & Checkout | `/pedidos` | Checkout (`POST /checkout`), polling (`/pagamento-atual`), retentativa, sincronização, cancelamento e gestão `/admin` |
| Pagamentos (Legado/Direct) | `/pedidos/{pedidoId}/pagamento*` | Endpoints auxiliares de pagamento PIX e Cartão |
| Webhooks Asaas | `/webhooks/asaas` | Recebimento autenticado via `asaas-access-token` e enfileiramento assíncrono |

---

## Contratos de Resposta, Mensageria e E-mails

- **Paginação (`PageResponse<T>`)**: `{ items, page, pageSize, totalItems, totalPages }`.
- **Erros (`ProblemDetail`, `application/problem+json`)**: padrão RFC 7807 com `{ type, title, status, detail, instance, timestamp, field?, errors?: [{ field, message }] }` nos status `401`, `403`, `404`, `409` e `422`.
- **Filas RabbitMQ** (publicação pós-commit via `@Observes(during = TransactionPhase.AFTER_SUCCESS)` + Dead Letter Exchange `drones.dlx`):
  - `notificacoes.email` → `notificacoes.email.dlq`
  - `estoque.estorno` → `estoque.estorno.dlq`
  - `pagamentos.processamento` → `pagamentos.processamento.dlq`
  - `pagamentos.webhooks` → `pagamentos.webhooks.dlq`
- **Templates Qute (`src/main/resources/templates/emails/`)**: `base.html`, `pedido-recebido.html`, `pedido-confirmado.html`, `pagamento-recusado.html`, `pedido-enviado.html`, `pedido-entregue.html`, `pedido-cancelado.html` e `recuperacao-senha.html`.

---

## Documentação Relacionada

- [Diretrizes do Backend (`backend/AGENTS.md`)](AGENTS.md)
- [Contexto do Projeto (`docs/CONTEXTO_PROJETO.md`)](../docs/CONTEXTO_PROJETO.md)
- [Regras de Negócio (`docs/REGRAS_NEGOCIO.md`)](../docs/REGRAS_NEGOCIO.md)
- [Modelo de Dados (`docs/modelo.plantuml`)](../docs/modelo.plantuml)
