# Contrato de Respostas da API (Backend ↔ Frontend)

Este documento descreve o formato real de respostas JSON e tratamento HTTP utilizado entre o backend **Quarkus** e o frontend **Angular 22** do **E-Commerce de Drones**.

---

## 1. Respostas de Sucesso

A API REST retorna diretamente os DTOs (`*ResponseDTO`) em JSON, sem envelope adicional:

- **`200 OK`**: retorno de recurso único (`DroneResponseDTO`, `PedidoResponseDTO`, `AuthUserResponseDTO`) ou listagem paginada (`PageResponse<T>`).
- **`201 Created`**: criação de recurso (`POST`), retornando o DTO criado no corpo da resposta.
- **`204 No Content`**: operações sem payload de retorno (ex.: `DELETE`, `POST /auth/logout`, `POST /clientes/esqueci-senha`, `POST /clientes/resetar-senha`).

### Exemplo — Recurso Único (`200 OK`)

```json
{
  "id": 1,
  "nome": "Drone DJI Mini 4 Pro",
  "preco": 7999.9,
  "quantidadeDisponivel": 12
}
```

---

## 2. Respostas Paginadas (`PageResponse<T>`)

Endpoints paginados retornam `drones.dto.PageResponse<T>` (espelhado em `frontend/src/app/core/models/PagedResponse.ts`):

- **`items`** (`array`): registros da página solicitada.
- **`page`** (`number`): índice da página atual (base `0`).
- **`pageSize`** (`number`): tamanho máximo de itens por página.
- **`totalItems`** (`number`): total absoluto de registros encontrados.
- **`totalPages`** (`number`): total de páginas calculado.

```json
{
  "items": [
    { "id": 1, "nome": "Drone DJI Mini 4 Pro" },
    { "id": 2, "nome": "Drone DJI Air 3" }
  ],
  "page": 0,
  "pageSize": 10,
  "totalItems": 18,
  "totalPages": 2
}
```

---

## 3. Respostas de Erro — RFC 7807 (`ProblemDetail`)

Todos os erros tratados pelos mappers JAX-RS (`ValidationExceptionMapper`, `ConstraintViolationExceptionMapper`, `NotFoundExceptionMapper`, `UnauthorizedExceptionMapper`, `SecurityUnauthorizedExceptionMapper`, `ForbiddenExceptionMapper`, `OptimisticLockExceptionMapper`, `WebApplicationExceptionMapper`) retornam **`Content-Type: application/problem+json`** no formato `drones.exception.ProblemDetail`:

| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `type` | `string` | URI identificadora da categoria de erro |
| `title` | `string` | Resumo legível do erro (`"Erro de validação"`, `"Não autorizado"`, `"Acesso negado"`, etc.) |
| `status` | `number` | Código HTTP (`401`, `403`, `404`, `409`, `422`, `500`) |
| `detail` | `string` | Mensagem descritiva do ocorrido |
| `instance` | `string` | Caminho da requisição (`uriInfo.getPath()`) |
| `timestamp` | `string` | Data/hora ISO-8601 da ocorrência |
| `field` | `string` *(opcional)* | Campo específico em violações de regra de negócio (`ValidationException`) |
| `errors` | `Array<{ field, message }>` *(opcional)* | Lista de erros por campo (Bean Validation ou `ValidationException`) |

### Exemplo — Erro de Validação (`422 Unprocessable Entity`)

```json
{
  "type": "http://localhost:8080/errors/validation-error",
  "title": "Erro de validação",
  "status": 422,
  "detail": "Um ou mais campos não passaram na validação.",
  "instance": "clientes",
  "timestamp": "2026-12-01T17:20:00.000",
  "errors": [
    {
      "field": "email",
      "message": "deve ser um endereço de e-mail bem formado"
    }
  ]
}
```

### Exemplo — Conflito de Concorrência (`409 Conflict`)

```json
{
  "type": "http://localhost:8080/errors/concurrency-conflict",
  "title": "Conflito de concorrência",
  "status": 409,
  "detail": "O recurso foi alterado por outra transação.",
  "instance": "pedidos/checkout",
  "timestamp": "2026-12-01T17:20:00.000"
}
```

---

## 4. Tratamento no Frontend Angular (`HttpClient` + `authInterceptor`)

1. **Injeção Condicional de Token (`AuthInterceptor.ts`)**:
   - Endpoints públicos (`/auth/login`, `/auth/refresh`, `/auth/logout`, `POST /clientes`, `/clientes/esqueci-senha`, `/clientes/resetar-senha`), consultas públicas de leitura (`GET /drones*`, `GET /avaliacoes/*`) e chamadas externas (`viacep.com.br`) seguem sem header `Authorization`.
   - Demais requisições recebem `Authorization: Bearer <token>`.
2. **Renovação Transparente em `401`**:
   - Ao receber `401` com `refreshToken` disponível, `authInterceptor` chama `POST /auth/refresh` uma única vez (`TENTATIVA_APOS_REFRESH`) e repete a requisição original. Se o refresh falhar, limpa a sessão e redireciona para `/login?returnUrl=...`.
3. **Acesso Negado em `403`**:
   - Respostas `403` dentro de `/admin` para usuários sem papel `ADMIN` redirecionam para `/minha-conta`.
4. **Exibição de Erros `ProblemDetail` em Formulários**:
   - Os componentes leem `erro.error?.errors` (mapeando cada `{ field, message }` para o `FormControl` correspondente via `setErrors({ serverError: message })`) e exibem `erro.error?.detail` como alerta acessível (`role="alert"`).
