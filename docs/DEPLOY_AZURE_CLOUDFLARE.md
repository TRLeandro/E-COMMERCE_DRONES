# Guia de Deploy em Produção — Azure (1 VM) + Cloudflare Pages + Asaas Real

Este guia detalha o passo a passo completo para colocar o **E-Commerce de Drones** no ar usando:
- **Backend e serviços em 1 VM Linux na Azure** (`docker-compose.azure.yml`) com subdomínio gratuito `*.cloudapp.azure.com` e HTTPS automático via **Caddy + Let's Encrypt**.
- **Frontend Angular 22 na Cloudflare Pages** com subdomínio gratuito `*.pages.dev`.
- **Pagamentos reais via Asaas Produção** (`https://api.asaas.com/v3`) com PIX e Cartão de Crédito.

---

## Arquitetura em Produção

```text
Navegador do Cliente
   │
   ├──► https://<seu-projeto>.pages.dev  (Cloudflare Pages — SPA Angular 22)
   │         └── chamadas REST + imagens (CORS liberado para a origem .pages.dev)
   ▼
https://<seu-dns>.<regiao>.cloudapp.azure.com  (VM Ubuntu na Azure — portas 80/443)
   └──► caddy (TLS Let's Encrypt automático + HSTS + limite 10 MB)
          └──► backend (Quarkus 3.32 / Java 25 — rede privada azure-net)
                 ├──► postgres  (PostgreSQL 17: dronesDb + keycloak)
                 ├──► keycloak  (26.1 prod + keycloak-init idempotente)
                 ├──► minio     (Object Storage S3 persistente p/ imagens)
                 ├──► rabbitmq  (RabbitMQ 4: 4 filas duráveis + DLQs)
                 ├──► SMTP real (Brevo ou Gmail App Password — porta 587 STARTTLS)
                 └──► Asaas     (https://api.asaas.com/v3 + webhook /webhooks/asaas)
```

---

## Pré-requisito: Sincronizar o Git

Antes de subir na Azure e na Cloudflare Pages:
1. Revise, teste (`./mvnw test` no backend e `npm test` no frontend) e faça commit das alterações pendentes.
2. Envie para a branch que você vai usar em produção (ex.: `main`).
3. Confirme que `.env.vps` e `.env.azure` **não** estão no Git (ambos estão listados no `.gitignore`).

---

## Parte 1 — Criar e Preparar a VM Linux na Azure (Azure for Students)

### 1.1 Criar a VM no Portal Azure
1. Acesse [portal.azure.com](https://portal.azure.com) com sua assinatura **Azure for Students** (US\$ 100 de crédito anual).
2. Vá em **Virtual Machines → Create → Azure virtual machine**:
   - **Resource group:** crie um novo (ex.: `rg-skyline-drones`).
   - **Region:** `Brazil South` (ou `East US` se houver restrição de cota na sua conta estudante).
   - **Image:** `Ubuntu Server 24.04 LTS - x64 Gen2`.
   - **Size:**
     - **Mínimo recomendado:** `Standard_B2s` (2 vCPU, 4 GB RAM, ~US\$ 30/mês) — exige o swap de 2 GB do passo 1.4.
     - **Folgado:** `Standard_B2ms` (2 vCPU, 8 GB RAM, ~US\$ 60/mês).
     - *Não use `Standard_B1s` (1 GB RAM): não comporta Keycloak + Quarkus + RabbitMQ + PostgreSQL + MinIO.*
   - **Authentication type:** `SSH public key` (baixe o arquivo `.pem` com segurança).
   - **Public inbound ports:** marque **SSH (22)**, **HTTP (80)** e **HTTPS (443)**.
   - **OS disk:** Standard SSD (30 GB ou 64 GB).
3. Finalize a criação da VM.

### 1.2 Ativar o Subdomínio Gratuito (`*.cloudapp.azure.com`)
1. Abra o recurso da VM criada → clique no **Public IP address**.
2. Em **Settings → Configuration**, preencha **DNS name label** com um nome único (ex.: `skyline-drones-api`).
3. Salve. Anote o FQDN completo exibido, por exemplo:
   ```text
   skyline-drones-api.brazilsouth.cloudapp.azure.com
   ```
   > **Dica:** no mesmo painel do IP Público, confirme que a alocação está como **Static** (padrão no SKU Standard) para o IP não mudar ao reiniciar a VM.

### 1.3 Configurar Firewall (NSG)
Confirme em **Networking → Network settings** que apenas as portas `22/tcp`, `80/tcp` e `443/tcp` (e opcionalmente `443/udp` para HTTP/3 no Caddy) estão abertas. Nunca exponha `5432`, `5672`, `8080`, `8180` ou `9000`.

### 1.4 Conectar na VM, Criar Swap (2 GB) e Instalar Docker
Conecte via SSH:
```bash
chmod 400 ~/Downloads/sua-chave.pem
ssh -i ~/Downloads/sua-chave.pem azureuser@skyline-drones-api.brazilsouth.cloudapp.azure.com
```

Na VM Ubuntu, configure 2 GB de swap (essencial em VMs de 4 GB RAM) e instale o Docker oficial:
```bash
# 1. Atualizar sistema e criar swap de 2 GB
sudo apt-get update && sudo apt-get upgrade -y
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Instalar Docker Engine + Docker Compose plugin
sudo apt-get install -y ca-certificates curl gnupg git openssl
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```
Faça logout (`exit`) e entre novamente via SSH para o grupo `docker` entrar em vigor.

---

## Parte 2 — Configurar E-mail SMTP Real (Sem Domínio Próprio)

Como a VM não usa Mailpit em produção, você precisa de um servidor SMTP real para envio de e-mails de pedidos e recuperação de senha. Sem domínio próprio, existem duas opções gratuitas imediatas:

- **Opção A — Brevo (recomendada, até 300 e-mails/dia grátis):**
  1. Crie conta em [brevo.com](https://www.brevo.com/) e valide seu e-mail pessoal como remetente (*Senders*).
  2. Em **SMTP & API → SMTP**, gere uma **SMTP Key**.
  3. Valores para `.env.azure`:
     - `MAILER_HOST=smtp-relay.brevo.com`
     - `MAILER_PORT=587`
     - `MAILER_START_TLS=REQUIRED`
     - `MAILER_USERNAME=<seu login SMTP do Brevo>`
     - `MAILER_PASSWORD=<sua SMTP Key>`
     - `MAILER_FROM=Skyline Drones <seu-email-validado@gmail.com>`
- **Opção B — Gmail com Senha de App (até ~100–500/dia):**
  1. Ative verificação em 2 etapas na conta Google e gere uma **Senha de App**.
  2. Use `MAILER_HOST=smtp.gmail.com`, `MAILER_PORT=587`, `MAILER_START_TLS=REQUIRED`, `MAILER_USERNAME=<seu@gmail.com>`, `MAILER_PASSWORD=<senha-de-app-16-caracteres>`, `MAILER_FROM=Skyline Drones <seu@gmail.com>`.

---

## Parte 3 — Configurar Asaas Produção (Pagamentos Reais)

> **Atenção:** no ambiente de produção (`https://api.asaas.com/v3`), cobranças PIX e Cartão de Crédito movimentam **dinheiro real** e estão sujeitas às taxas da sua conta Asaas.

1. **Aprovação da conta (KYC):** conclua o envio de documentos e aguarde a aprovação da sua conta no painel [asaas.com](https://www.asaas.com/).
2. **Chave PIX obrigatória:** cadastre pelo menos uma chave PIX ativa na sua conta Asaas (sem chave PIX ativa, o endpoint `/payments/{id}/pixQrCode` retorna erro HTTP 400).
3. **Gerar Chave de API de Produção:**
   - No painel Asaas, vá em **Integrações → Chaves de API → Gerar nova chave de API**.
   - A chave começa com `$aact_prod_...`.
   - **Cuidado com o cifrão (`$`):** cole o valor literal em `ASAAS_API_KEY=` dentro do `.env.azure` **sem aspas**. Nunca execute `source .env.azure` no terminal (o bash expandiria `$aact_prod_...` para vazio).
4. **Cadastrar Webhook no Painel Asaas** *(faça após gerar `.env.azure` na Parte 4)*:
   - Consulte o token gerado: `grep '^ASAAS_WEBHOOK_TOKEN=' .env.azure`
   - No painel Asaas → **Integrações → Webhooks → Adicionar Webhook**:
     - **URL:** `https://<seu-dns>.<regiao>.cloudapp.azure.com/webhooks/asaas`
     - **Token de autenticação (`asaas-access-token`):** cole o valor de `ASAAS_WEBHOOK_TOKEN`.
     - **Versão da API:** `v3`
     - **Tipo de envio:** Sequencial (ou Assíncrono).
     - **Eventos:** marque `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`, `PAYMENT_DELETED`, `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED` e `PAYMENT_REPROVED_BY_RISK_ANALYSIS`.

---

## Parte 4 — Subir o Backend na VM Azure

Na VM Ubuntu:
```bash
git clone <URL_DO_SEU_REPOSITORIO> ecommerce-drones
cd ecommerce-drones

# 1. Gerar .env.azure com segredos criptográficos fortes (permissão 600)
./deploy/scripts/setup-azure.sh

# 2. Editar .env.azure e preencher domínio, e-mail ACME, URL Cloudflare, SMTP e ASAAS_API_KEY
nano .env.azure
```

Verifique especialmente estes campos no `.env.azure`:
- `AZURE_API_DOMAIN=<seu-dns>.<regiao>.cloudapp.azure.com` *(sem `https://`)*
- `CADDY_ACME_EMAIL=<seu-email-real>`
- `APP_FRONTEND_URL=https://<seu-projeto>.pages.dev` *(atualize novamente após a Parte 5 se o nome mudar)*
- `CORS_ORIGINS=https://<seu-projeto>.pages.dev` *(sem barra `/` no final)*
- `MAILER_HOST`, `MAILER_USERNAME`, `MAILER_PASSWORD`, `MAILER_FROM`
- `ASAAS_BASE_URL=https://api.asaas.com/v3`
- `ASAAS_API_KEY=$aact_prod_...` *(sem aspas)*

Valide o manifesto e suba toda a stack:
```bash
docker compose -f docker-compose.azure.yml config >/dev/null && echo "Compose OK"
docker compose -f docker-compose.azure.yml up -d --build
docker compose -f docker-compose.azure.yml ps
```

Aguarde todos os serviços contínuos (`postgres`, `keycloak`, `minio`, `rabbitmq`, `backend`, `caddy`) ficarem `healthy` e `keycloak-init` finalizar com `Exited (0)`.

Teste o HTTPS automático e a saúde da API a partir da sua máquina local:
```bash
curl -i https://<seu-dns>.<regiao>.cloudapp.azure.com/proxy-health
curl -i https://<seu-dns>.<regiao>.cloudapp.azure.com/q/health/ready
```
Se o Caddy demorar ~15–30 segundos na primeira subida, é normal enquanto o Let's Encrypt emite o certificado TLS. Para acompanhar: `docker compose -f docker-compose.azure.yml logs -f caddy`.

---

## Parte 5 — Publicar o Frontend na Cloudflare Pages

1. Acesse [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Selecione o repositório do projeto e a branch de produção (ex.: `main`).
3. Configure o build:
   - **Framework preset:** `None` (ou Angular, sobrescrevendo os campos abaixo)
   - **Root directory (advanced):** `frontend`
   - **Build command:** `npm run build:cloudflare`
   - **Build output directory:** `dist/ecommerce-drones-frontend/browser`
4. Em **Environment variables (Production)**, adicione:
   - `NODE_VERSION` = `22`
   - `NG_APP_API_URL` = `https://<seu-dns>.<regiao>.cloudapp.azure.com` *(com `https://`, sem barra final)*
5. Clique em **Save and Deploy**.
6. Ao finalizar, copie a URL gratuita gerada (ex.: `https://skyline-drones.pages.dev`).
7. **Volte na VM Azure**, confirme que `APP_FRONTEND_URL` e `CORS_ORIGINS` em `.env.azure` batem **exatamente** com essa URL e recrie apenas o backend se alterou:
   ```bash
   nano .env.azure
   docker compose -f docker-compose.azure.yml up -d backend
   ```

> **Sobre Preview Deployments da Cloudflare:** se você testar URLs de preview (`https://<hash>.skyline-drones.pages.dev`), lembre-se que o CORS só libera a origem listada em `CORS_ORIGINS`. Você pode listar múltiplas origens separadas por vírgula se precisar.

---

## Parte 6 — Primeiro Acesso e Checklist de Validação Real

1. **Consultar credenciais iniciais do admin** (na VM Azure):
   ```bash
   grep -E '^VPS_ADMIN_(USERNAME|EMAIL|PASSWORD)=' .env.azure
   ```
2. **Trocar a senha do admin imediatamente:**
   - Acesse `https://<seu-projeto>.pages.dev/login`.
   - Entre com o usuário/senha acima e vá em **Minha Conta → Segurança** (`/minha-conta/seguranca`) para trocar a senha.
3. **Conferir catálogo inicial (Migration `V2`):**
   - Em `%prod`, o Flyway executa `V1__schema_inicial.sql` (schema) e `V2__carga_inicial_catalogo.sql` (Estados/Cidades, Fornecedores, Marcas, Modelos, Câmeras, Promoções, 6 drones de catálogo e o **Drone Teste Asaas PIX** de **R\$ 5,00**), sem criar usuários ou pedidos fictícios.
   - Pelo painel `/admin`, faça o upload de imagens para os drones para validar o MinIO.
4. **Teste ponta a ponta de pagamento real (Asaas Produção):**
   - Utilize o **Drone Teste Asaas PIX** (R\$ 5,00 — valor mínimo aceito pelo Asaas em produção, sem promoção vinculada) já criado pela migration `V2`.
   - Crie uma conta de cliente real (CPF válido e e-mail real seu) e valide o fluxo de **Esqueci minha senha** (confirma o SMTP).
   - Faça o checkout via **PIX**: escaneie o QR Code ou copie o código e pague os R\$ 5,00.
   - Verifique se o webhook do Asaas chegou em `/webhooks/asaas` e mudou o pedido automaticamente de `PENDENTE` para `PAGO` (e enviou o e-mail de confirmação).
   - Teste o **cancelamento com estorno real** (`refund`) no Asaas pelo painel ou por "Meus pedidos", e depois inative/remova o **Drone Teste Asaas PIX** pelo painel `/admin`.

---

## Parte 7 — Backup Automático, Atualizações e Economia de Créditos

### Atualizar o sistema sem perder dados
```bash
cd ~/ecommerce-drones
git pull
docker compose -f docker-compose.azure.yml up -d --build
```
*(Nunca execute `down -v`, pois `-v` apaga os volumes do PostgreSQL, MinIO, RabbitMQ e certificados do Caddy.)*

### Backup automático diário do PostgreSQL
O script [backup-db.sh](file:///home/leandro/Programas/unitins/topicos-2/E-COMMERCE_DRONES/deploy/scripts/backup-db.sh) já suporta `ENV_FILE` e `COMPOSE_FILE`:
```bash
# Teste manual na VM:
ENV_FILE=.env.azure COMPOSE_FILE=docker-compose.azure.yml ./deploy/scripts/backup-db.sh
```
Para agendar diariamente às 03:00 via `crontab -e`:
```cron
0 3 * * * cd /home/azureuser/ecommerce-drones && ENV_FILE=/home/azureuser/ecommerce-drones/.env.azure COMPOSE_FILE=/home/azureuser/ecommerce-drones/docker-compose.azure.yml ./deploy/scripts/backup-db.sh >> /home/azureuser/backup.log 2>&1
```

### Controle de custos no Azure for Students
- Configure um **Budget Alert** em **Cost Management → Budgets** (ex.: avisar ao atingir US\$ 25, US\$ 50 e US\$ 80).
- Se o sistema não precisar ficar no ar 24/7 (ex.: período entre apresentações), clique em **Stop (Deallocate)** na VM no Portal Azure para parar a cobrança de computação (você paga apenas poucos dólares/mês pelo disco + IP estático; ao ligar de volta, o Docker sobe todos os containers automaticamente por causa de `restart: unless-stopped`).
