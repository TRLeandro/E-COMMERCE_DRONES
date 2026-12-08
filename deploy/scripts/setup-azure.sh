#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
EXAMPLE_FILE="${ROOT_DIR}/.env.azure.example"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/.env.azure}"

echo "==> Validando pré-requisitos para deploy na VM Azure..."

if ! command -v openssl >/dev/null 2>&1; then
  echo "ERRO: 'openssl' não encontrado no PATH. Instale com: sudo apt-get install -y openssl" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "ERRO: Docker + plugin Docker Compose não encontrados." >&2
  exit 1
fi

if [ ! -f "${EXAMPLE_FILE}" ]; then
  echo "ERRO: Arquivo modelo não encontrado em ${EXAMPLE_FILE}" >&2
  exit 1
fi

if [ ! -f "${ENV_FILE}" ]; then
  cp "${EXAMPLE_FILE}" "${ENV_FILE}"
  echo "==> Arquivo ${ENV_FILE} criado a partir de .env.azure.example."
else
  echo "==> Arquivo ${ENV_FILE} já existe. Preservando valores existentes (modo idempotente)."
fi

generate_secret() {
  local bytes="${1:-32}"
  openssl rand -base64 "$((bytes * 2))" | tr -dc 'A-Za-z0-9' | head -c "${bytes}"
}

ensure_key_exists() {
  local key="$1"
  local default_line="$2"
  if ! grep -qE "^${key}=" "${ENV_FILE}"; then
    printf '\n%s\n' "${default_line}" >> "${ENV_FILE}"
  fi
}

ensure_secret() {
  local key="$1"
  local length="${2:-32}"
  ensure_key_exists "${key}" "${key}=__GENERATE__"

  local current_value
  current_value="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2-)"

  if [ -z "${current_value}" ] || [ "${current_value}" = "__GENERATE__" ]; then
    local new_secret
    new_secret="$(generate_secret "${length}")"
    local tmp_file
    tmp_file="$(mktemp)"
    awk -v k="${key}" -v v="${new_secret}" '
      BEGIN { FS=OFS="=" }
      $1 == k { print k, v; next }
      { print }
    ' "${ENV_FILE}" > "${tmp_file}"
    mv "${tmp_file}" "${ENV_FILE}"
    echo "    [+] Segredo forte gerado para ${key}"
  else
    echo "    [=] ${key} já configurado (preservado)"
  fi
}

echo "==> Garantindo segredos criptográficos fortes em ${ENV_FILE}..."
ensure_secret "POSTGRES_PASSWORD" 32
ensure_secret "KC_BOOTSTRAP_ADMIN_PASSWORD" 32
ensure_secret "KEYCLOAK_CLIENT_SECRET" 40
ensure_secret "VPS_ADMIN_PASSWORD" 20
ensure_secret "MINIO_ROOT_PASSWORD" 32
ensure_secret "RABBITMQ_DEFAULT_PASS" 32
ensure_secret "ASAAS_WEBHOOK_TOKEN" 40

chmod 600 "${ENV_FILE}"

echo ""
echo "==> Setup concluído! Permissões de ${ENV_FILE} definidas para 600."
echo ""
echo "Antes de subir os containers, edite ${ENV_FILE} e preencha:"
echo "  1. AZURE_API_DOMAIN  (ex.: skyline-drones-api.brazilsouth.cloudapp.azure.com)"
echo "  2. CADDY_ACME_EMAIL  (seu e-mail para o certificado TLS Let's Encrypt)"
echo "  3. APP_FRONTEND_URL e CORS_ORIGINS (ex.: https://seu-projeto.pages.dev)"
echo "  4. MAILER_HOST, MAILER_USERNAME, MAILER_PASSWORD e MAILER_FROM (SMTP real)"
echo "  5. ASAAS_API_KEY     (chave de produção \$aact_prod_... sem aspas)"
echo ""
echo "Depois valide e suba com:"
echo "  docker compose -f docker-compose.azure.yml config"
echo "  docker compose -f docker-compose.azure.yml up -d --build"
