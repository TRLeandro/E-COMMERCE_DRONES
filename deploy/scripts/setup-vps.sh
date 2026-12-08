#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
EXAMPLE_FILE="${ROOT_DIR}/.env.vps.example"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/.env.vps}"

echo "==> Validando pré-requisitos da VPS local..."

if ! command -v openssl >/dev/null 2>&1; then
  echo "ERRO: 'openssl' não encontrado no PATH. Instale o openssl antes de continuar." >&2
  exit 1
fi

COMPOSE_CMD=""
CONTAINER_ENGINE=""
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  CONTAINER_ENGINE="docker"
  COMPOSE_CMD="docker compose"
elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
  CONTAINER_ENGINE="podman"
  COMPOSE_CMD="podman compose"
elif command -v podman-compose >/dev/null 2>&1; then
  CONTAINER_ENGINE="podman"
  COMPOSE_CMD="podman-compose"
else
  echo "ERRO: Docker Compose (ou Podman Compose) não encontrado. Instale Docker + plugin Compose." >&2
  exit 1
fi

echo "    Runtime detectado: ${CONTAINER_ENGINE} (${COMPOSE_CMD})"
echo "    OpenSSL: $(openssl version)"

if [ ! -f "${EXAMPLE_FILE}" ]; then
  echo "ERRO: Arquivo modelo não encontrado em ${EXAMPLE_FILE}" >&2
  exit 1
fi

if [ ! -f "${ENV_FILE}" ]; then
  cp "${EXAMPLE_FILE}" "${ENV_FILE}"
  echo "==> Arquivo ${ENV_FILE} criado a partir de .env.vps.example."
else
  echo "==> Arquivo ${ENV_FILE} já existe. Preservando segredos existentes (modo idempotente)."
fi

generate_secret() {
  local bytes="${1:-24}"
  # Alfanumérico + seguro para URLs/JDBC/AMQP/CLI sem caracteres especiais problemáticos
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

# Verifica restrição de porta privilegiada (80) em Podman rootless
HTTP_PORT_VAL="$(grep -E '^HTTP_PORT=' "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2- || true)"
HTTP_PORT_VAL="${HTTP_PORT_VAL:-80}"
if [ "${CONTAINER_ENGINE}" = "podman" ] && [ "$(id -u)" -ne 0 ] && [ "${HTTP_PORT_VAL}" -lt 1024 ] 2>/dev/null; then
  UNPRIV_START="$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start 2>/dev/null || echo 1024)"
  if [ "${UNPRIV_START}" -gt "${HTTP_PORT_VAL}" ] 2>/dev/null; then
    echo ""
    echo "AVISO: Podman rootless detectado com net.ipv4.ip_unprivileged_port_start=${UNPRIV_START}."
    echo "       Para publicar na porta ${HTTP_PORT_VAL} (http://localhost), libere a porta no kernel:"
    echo "         sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80"
    echo "       Ou ajuste HTTP_PORT=8088 em ${ENV_FILE}."
  fi
fi

VPS_ADMIN_USER="$(grep -E '^VPS_ADMIN_USERNAME=' "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2-)"
VPS_ADMIN_MAIL="$(grep -E '^VPS_ADMIN_EMAIL=' "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2-)"

echo ""
echo "==> Setup concluído com sucesso! Permissões de ${ENV_FILE} definidas para 600."
echo "    Administrador inicial da loja (Keycloak role ADMIN):"
echo "      Usuário: ${VPS_ADMIN_USER}"
echo "      E-mail : ${VPS_ADMIN_MAIL}"
echo "      Senha  : armazenada em VPS_ADMIN_PASSWORD dentro de ${ENV_FILE}"
echo "               (consulte com: grep '^VPS_ADMIN_PASSWORD=' .env.vps)"
echo "      Recomendação: altere a senha após o primeiro login em /minha-conta/seguranca."
echo ""
echo "Próximos passos:"
echo "  ${COMPOSE_CMD} -f docker-compose.vps.yml config"
echo "  ${COMPOSE_CMD} -f docker-compose.vps.yml up -d --build"
