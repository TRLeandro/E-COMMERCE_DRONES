#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/.env.vps}"
COMPOSE_FILE="${COMPOSE_FILE:-${ROOT_DIR}/docker-compose.vps.yml}"
BACKUP_DIR="${BACKUP_DIR:-${ROOT_DIR}/backups}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"

if [ ! -f "${ENV_FILE}" ]; then
  echo "ERRO: Arquivo ${ENV_FILE} não encontrado. Execute ./deploy/scripts/setup-vps.sh primeiro." >&2
  exit 1
fi

get_env_val() {
  local key="$1"
  local fallback="${2:-}"
  local val
  val="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2- || true)"
  printf '%s' "${val:-$fallback}"
}

POSTGRES_USER="$(get_env_val "POSTGRES_USER" "drones")"
POSTGRES_DB="$(get_env_val "POSTGRES_DB" "dronesDb")"
KEYCLOAK_DB_NAME="$(get_env_val "KEYCLOAK_DB_NAME" "keycloak")"

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(docker compose)
elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(podman compose)
elif command -v podman-compose >/dev/null 2>&1; then
  COMPOSE_CMD=(podman-compose)
else
  echo "ERRO: Docker Compose (ou Podman Compose) não encontrado." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

dump_database() {
  local db_name="$1"
  local output_file="${BACKUP_DIR}/${db_name}-${TIMESTAMP}.sql.gz"
  echo "==> Gerando backup compactado do banco '${db_name}'..."
  "${COMPOSE_CMD[@]}" -f "${COMPOSE_FILE}" exec -T postgres \
    pg_dump -U "${POSTGRES_USER}" -d "${db_name}" \
      --clean --if-exists --no-owner --no-privileges \
    | gzip -9 > "${output_file}"

  gzip -t "${output_file}"
  if [ ! -s "${output_file}" ]; then
    echo "ERRO: Arquivo de backup vazio: ${output_file}" >&2
    exit 1
  fi
  chmod 600 "${output_file}"
  echo "    OK: ${output_file} ($(du -h "${output_file}" | awk '{print $1}'))"
}

dump_database "${POSTGRES_DB}"
dump_database "${KEYCLOAK_DB_NAME}"

echo "==> Backup concluído em ${BACKUP_DIR}."
