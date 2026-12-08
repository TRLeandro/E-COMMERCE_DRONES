#!/bin/sh
set -eu

KEYCLOAK_DB="${KEYCLOAK_DB_NAME:-keycloak}"

echo "[postgres-init] Verificando database dedicado do Keycloak: ${KEYCLOAK_DB}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE "${KEYCLOAK_DB}" OWNER "${POSTGRES_USER}"'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${KEYCLOAK_DB}')\gexec
EOSQL
echo "[postgres-init] Database '${KEYCLOAK_DB}' garantido com sucesso."
