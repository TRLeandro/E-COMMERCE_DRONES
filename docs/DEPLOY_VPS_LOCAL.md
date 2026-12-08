# Guia Operacional — VPS Local e Produção (Docker Compose)

Este guia descreve como provisionar, operar, fazer backup e migrar para uma VPS Linux na nuvem a stack completa de produção do **E-Commerce de Drones** usando `docker-compose.vps.yml`, sem interferir no ambiente de desenvolvimento (`compose.yaml`, `%dev` e `%test`).

---

## 1. Arquitetura da Stack VPS

Todos os serviços rodam em uma **rede privada isolada** (`vps-net`). Apenas o proxy reverso **Nginx** publica porta no host (`${HTTP_PORT:-80}:80`, acessível em `http://localhost`).

```text
Navegador / Cliente HTTP
        │  http://localhost (porta 80)
        ▼
┌──────────────────────────────────────────────────────────┐
│  nginx (drones-vps-nginx) — única porta exposta no host  │
│   ├── /        -> SPA Angular 22 (build prod, gzip)      │
│   └── /api/*   -> proxy_pass http://backend:8080/        │
└───────────────────────────────┬──────────────────────────┘
                                │ rede interna vps-net
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
  backend (Quarkus 3.32)   keycloak (26.1 prod)    minio (S3)
  - Java 25 (não-root)     - DB: postgres/keycloak - Volume persistente
  - Flyway (%prod)         - Realm: drones         - Bucket privado
  - /q/health/ready        - Client confidencial
        │
        ├──► postgres (PostgreSQL 17: dronesDb + keycloak)
        ├──► rabbitmq (RabbitMQ 4: 4 filas duráveis + DLQs)
        ├──► mailpit  (SMTP interno :1025 — ou SMTP cloud via .env.vps)
        └──► Asaas    (HTTPS externo — Sandbox/Produção via .env.vps)
```

> **Compatibilidade Docker / Podman:** todos os comandos abaixo usam `docker compose`; em máquinas com Podman, substitua `docker compose` por `podman compose`. Em Podman rootless, para publicar na porta `80` do host, habilite uma vez:
> ```bash
> sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80
> ```
> Para tornar permanente entre reinicializações:
> ```bash
> echo 'net.ipv4.ip_unprivileged_port_start=80' | sudo tee /etc/sysctl.d/99-unprivileged-ports.conf
> sudo sysctl --system
> ```

---

## 2. Primeiro Setup (Bootstrap Idempotente)

1. Gere `.env.vps` com senhas e segredos criptográficos fortes (não sobrescreve valores já existentes):
   ```bash
   ./deploy/scripts/setup-vps.sh
   ```
2. (Opcional) Preencha `ASAAS_API_KEY` em `.env.vps` se desejar testar criação real de cobranças no Asaas Sandbox.
3. Valide o manifesto resolvido:
   ```bash
   docker compose -f docker-compose.vps.yml config
   ```
4. Compile as imagens e suba toda a stack:
   ```bash
   docker compose -f docker-compose.vps.yml up -d --build
   ```
5. Acompanhe a saúde dos containers:
   ```bash
   docker compose -f docker-compose.vps.yml ps
   ```
   Todos os serviços contínuos (`postgres`, `keycloak`, `minio`, `rabbitmq`, `mailpit`, `backend`, `nginx`) devem reportar estado `healthy`, e `keycloak-init` deve encerrar com status `Exited (0)`.

---

## 3. Credenciais Iniciais do Administrador

O usuário administrador inicial da loja é provisionado automaticamente pelo container `keycloak-init` no **Keycloak** (realm `drones`, role `ADMIN`), sem armazenar senhas no PostgreSQL. No primeiro login (`POST /api/auth/login`), o backend sincroniza automaticamente o perfil local na tabela `usuario`.

- **Consultar usuário e senha gerados no setup:**
  ```bash
  grep -E '^VPS_ADMIN_(USERNAME|EMAIL|PASSWORD)=' .env.vps
  ```
- **Troca obrigatória recomendada no primeiro acesso:**
  1. Acesse `http://localhost/login` com o usuário e senha obtidos acima.
  2. Navegue até **Minha Conta → Segurança** (`http://localhost/minha-conta/seguranca`) e defina uma nova senha pessoal.
  3. O bootstrap (`keycloak-init`) é idempotente e **nunca sobrescreve** a senha de um usuário já existente em reinicializações ou redeployments futuros.

---

## 4. Comandos Operacionais do Dia a Dia

### Ver logs em tempo real
```bash
# Todos os serviços
docker compose -f docker-compose.vps.yml logs -f --tail=100

# Serviço específico (ex.: backend, keycloak, nginx, postgres)
docker compose -f docker-compose.vps.yml logs -f backend
```

### Parar e reiniciar sem perder dados
```bash
# Reiniciar toda a stack preservando volumes (Docker Compose)
docker compose -f docker-compose.vps.yml restart

# Recriar containers preservando volumes e respeitando depends_on (recomendado em Podman Compose)
podman compose -f docker-compose.vps.yml down && podman compose -f docker-compose.vps.yml up -d

# Parar os containers preservando volumes (PostgreSQL, MinIO e RabbitMQ)
docker compose -f docker-compose.vps.yml down
```

> **Atenção:** nunca use `down -v` em produção, pois `-v` apaga os volumes persistentes (`drones_vps_postgres_data`, `drones_vps_minio_data`, `drones_vps_rabbitmq_data`).

### Atualizar aplicação (Deploy sem perder dados)
```bash
git pull
docker compose -f docker-compose.vps.yml up -d --build
```
O Flyway aplicará automaticamente novas migrations versionadas em `backend/src/main/resources/db/migration/` preservando todos os dados existentes.

### Modo Debug Opcional (Inspecionar E-mails e Filas)
Por padrão, nem Mailpit nem RabbitMQ Management são expostos no host. Quando precisar inspecionar e-mails enviados ou filas/DLQs localmente em `127.0.0.1`:
```bash
docker compose -f docker-compose.vps.yml -f docker-compose.vps.debug.yml up -d
```
- **Mailpit UI:** `http://127.0.0.1:8025`
- **RabbitMQ Management:** `http://127.0.0.1:15672` (usuário/senha em `RABBITMQ_DEFAULT_USER` / `RABBITMQ_DEFAULT_PASS` no `.env.vps`)

Para encerrar o modo debug e fechar as portas locais:
```bash
docker compose -f docker-compose.vps.yml up -d
```

---

## 5. Backup e Restore do PostgreSQL

### Gerar backup compactado (`.sql.gz`)
O script gera backups separados de `dronesDb` e `keycloak` na pasta `backups/` (ignorada pelo Git, permissão `700`/`600`) e valida a integridade com `gzip -t`:
```bash
./deploy/scripts/backup-db.sh
```

### Restaurar um backup
1. Pare temporariamente `backend` e `keycloak` para evitar conexões abertas durante o restore:
   ```bash
   docker compose -f docker-compose.vps.yml stop backend keycloak
   ```
2. Restaure o banco desejado (substitua o caminho pelo arquivo `.sql.gz` desejado):
   ```bash
   POSTGRES_USER=$(grep -E '^POSTGRES_USER=' .env.vps | tail -n1 | cut -d= -f2-)
   POSTGRES_DB=$(grep -E '^POSTGRES_DB=' .env.vps | tail -n1 | cut -d= -f2-)
   KEYCLOAK_DB_NAME=$(grep -E '^KEYCLOAK_DB_NAME=' .env.vps | tail -n1 | cut -d= -f2-)

   gunzip -c backups/dronesDb-YYYYMMDD-HHMMSS.sql.gz \
     | docker compose -f docker-compose.vps.yml exec -T postgres \
       psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1

   gunzip -c backups/keycloak-YYYYMMDD-HHMMSS.sql.gz \
     | docker compose -f docker-compose.vps.yml exec -T postgres \
       psql -U "$POSTGRES_USER" -d "$KEYCLOAK_DB_NAME" -v ON_ERROR_STOP=1
   ```
3. Suba novamente os serviços:
   ```bash
   docker compose -f docker-compose.vps.yml start keycloak backend
   ```

---

## 6. Checklist para Migração para VPS Linux na Nuvem

A mesma estrutura `docker-compose.vps.yml` foi projetada para rodar em uma VPS Linux (Ubuntu/Debian/Rocky) com mínimos ajustes de borda e `.env.vps`:

- [ ] **Firewall do servidor (UFW/nftables):** liberar apenas `22/tcp` (SSH com chave), `80/tcp` e `443/tcp`; manter `5432`, `5672`, `8080`, `8180`, `9000` fechadas (já não expostas no Compose).
- [ ] **Domínio e HTTPS (TLS):** terminar TLS na frente do Nginx (via Certbot/Let's Encrypt no Nginx, Caddy ou Cloudflare Tunnel/Proxy) redirecionando HTTP → HTTPS e adicionando header `Strict-Transport-Security`.
- [ ] **URLs e CORS em `.env.vps`:** atualizar:
  - `APP_FRONTEND_URL=https://seu-dominio.com.br`
  - `CORS_ORIGINS=https://seu-dominio.com.br`
- [ ] **SMTP Real em `.env.vps`:** substituir `mailpit` pelo provedor transacional (Amazon SES, Resend, Postmark, Brevo, SendGrid):
  - `MAILER_HOST`, `MAILER_PORT=587`, `MAILER_START_TLS=REQUIRED`, `MAILER_USERNAME`, `MAILER_PASSWORD`, `MAILER_FROM` (com domínio validado via SPF/DKIM/DMARC).
- [ ] **Object Storage Cloud (AWS S3 / Cloudflare R2):**
  - Configurar `S3_ENDPOINT_URL` (para R2/compatível; ou remover/ajustar para AWS S3), `AWS_REGION`, `APP_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` e `S3_PATH_STYLE_ACCESS=false` (se AWS S3 virtual-hosted).
- [ ] **Gateway Asaas em Produção:**
  - Alterar `ASAAS_BASE_URL=https://api.asaas.com/v3`, configurar `ASAAS_API_KEY` de produção e registrar no painel do Asaas a URL pública `https://seu-dominio.com.br/api/webhooks/asaas` com o header `asaas-access-token` igual ao `ASAAS_WEBHOOK_TOKEN` do `.env.vps`.
- [ ] **Rotina de Backup Automático:** agendar `deploy/scripts/backup-db.sh` via `cron` ou `systemd timer` com cópia offsite (S3/R2/Backblaze) e teste periódico de restore.
- [ ] **Troca de Senha do Admin Inicial:** alterar `VPS_ADMIN_PASSWORD` imediatamente no primeiro acesso e manter `.env.vps` com `chmod 600` fora de qualquer repositório.
