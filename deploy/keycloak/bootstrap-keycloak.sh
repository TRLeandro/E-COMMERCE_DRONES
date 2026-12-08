#!/usr/bin/env bash
set -euo pipefail

KCADM="/opt/keycloak/bin/kcadm.sh"
KCADM_CFG="/tmp/kcadm.config"
KEYCLOAK_URL="${KEYCLOAK_INTERNAL_URL:-http://keycloak:8080}"
REALM="${KEYCLOAK_REALM:-drones}"
CLIENT_ID="${KEYCLOAK_CLIENT_ID:-drones-backend}"
CLIENT_SECRET="${KEYCLOAK_CLIENT_SECRET:?KEYCLOAK_CLIENT_SECRET deve ser informado}"
ADMIN_USER="${KC_BOOTSTRAP_ADMIN_USERNAME:?KC_BOOTSTRAP_ADMIN_USERNAME deve ser informado}"
ADMIN_PASS="${KC_BOOTSTRAP_ADMIN_PASSWORD:?KC_BOOTSTRAP_ADMIN_PASSWORD deve ser informado}"

VPS_ADMIN_USERNAME="${VPS_ADMIN_USERNAME:-admin.drones}"
VPS_ADMIN_EMAIL="${VPS_ADMIN_EMAIL:-admin@skylinedrones.local}"
VPS_ADMIN_FIRST_NAME="${VPS_ADMIN_FIRST_NAME:-Administrador}"
VPS_ADMIN_LAST_NAME="${VPS_ADMIN_LAST_NAME:-Skyline}"
VPS_ADMIN_PASSWORD="${VPS_ADMIN_PASSWORD:?VPS_ADMIN_PASSWORD deve ser informado}"

cleanup() {
  rm -f "${KCADM_CFG}"
}
trap cleanup EXIT

kcadm() {
  "${KCADM}" "$@" --config "${KCADM_CFG}"
}

echo "[keycloak-init] Aguardando Keycloak responder em ${KEYCLOAK_URL}..."
ready=false
for i in $(seq 1 60); do
  if kcadm config credentials \
      --server "${KEYCLOAK_URL}" \
      --realm master \
      --user "${ADMIN_USER}" \
      --password "${ADMIN_PASS}" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 2
done

if [ "${ready}" != "true" ]; then
  echo "[keycloak-init] ERRO: Keycloak não ficou pronto para autenticação administrativa." >&2
  exit 1
fi

echo "[keycloak-init] Autenticado no realm master."

if ! kcadm get "realms/${REALM}" >/dev/null 2>&1; then
  echo "[keycloak-init] Realm '${REALM}' ausente. Criando a partir de /opt/bootstrap/realm-drones-prod.json..."
  kcadm create realms -f /opt/bootstrap/realm-drones-prod.json >/dev/null
  echo "[keycloak-init] Realm '${REALM}' criado com sucesso."
else
  echo "[keycloak-init] Realm '${REALM}' já existe. Aplicando sincronização idempotente..."
  kcadm update "realms/${REALM}" -s sslRequired=none -s enabled=true >/dev/null
fi

# Garante roles de realm ADMIN e CLIENTE
for role in ADMIN CLIENTE; do
  if ! kcadm get "realms/${REALM}/roles/${role}" >/dev/null 2>&1; then
    kcadm create "realms/${REALM}/roles" -s "name=${role}" >/dev/null
    echo "[keycloak-init] Role '${role}' criada."
  fi
done

# Localiza e sincroniza o secret e flags do client confidencial drones-backend
CLIENT_UUID="$(kcadm get clients -r "${REALM}" -q "clientId=${CLIENT_ID}" --fields id --format csv --noquotes | tr -d '\r' | head -n 1)"
if [ -z "${CLIENT_UUID}" ]; then
  echo "[keycloak-init] ERRO: Client '${CLIENT_ID}' não encontrado no realm '${REALM}'." >&2
  exit 1
fi

kcadm update "clients/${CLIENT_UUID}" -r "${REALM}" \
  -s enabled=true \
  -s publicClient=false \
  -s clientAuthenticatorType=client-secret \
  -s "secret=${CLIENT_SECRET}" \
  -s directAccessGrantsEnabled=true \
  -s serviceAccountsEnabled=true \
  -s fullScopeAllowed=true >/dev/null
echo "[keycloak-init] Client '${CLIENT_ID}' sincronizado com secret forte via ambiente."

# Garante permissões realm-management na service account do backend
SA_USER="service-account-${CLIENT_ID}"
kcadm add-roles -r "${REALM}" \
  --uusername "${SA_USER}" \
  --cclientid realm-management \
  --rolename manage-users \
  --rolename view-users \
  --rolename query-users \
  --rolename view-realm >/dev/null 2>&1 || true

# Provisiona usuário administrador inicial de forma idempotente (sem sobrescrever senha se já existir)
EXISTING_ADMIN_ID="$(kcadm get users -r "${REALM}" -q "username=${VPS_ADMIN_USERNAME}" -q exact=true --fields id --format csv --noquotes | tr -d '\r' | head -n 1)"
if [ -z "${EXISTING_ADMIN_ID}" ]; then
  echo "[keycloak-init] Criando usuário administrador inicial '${VPS_ADMIN_USERNAME}'..."
  kcadm create users -r "${REALM}" \
    -s "username=${VPS_ADMIN_USERNAME}" \
    -s "email=${VPS_ADMIN_EMAIL}" \
    -s "firstName=${VPS_ADMIN_FIRST_NAME}" \
    -s "lastName=${VPS_ADMIN_LAST_NAME}" \
    -s enabled=true \
    -s emailVerified=true >/dev/null

  kcadm set-password -r "${REALM}" \
    --username "${VPS_ADMIN_USERNAME}" \
    --new-password "${VPS_ADMIN_PASSWORD}" >/dev/null

  echo "[keycloak-init] Usuário administrador inicial '${VPS_ADMIN_USERNAME}' criado."
else
  echo "[keycloak-init] Usuário administrador inicial '${VPS_ADMIN_USERNAME}' já existe (preservando credenciais atuais)."
fi

kcadm add-roles -r "${REALM}" \
  --uusername "${VPS_ADMIN_USERNAME}" \
  --rolename ADMIN >/dev/null

echo "[keycloak-init] Bootstrap do Keycloak concluído com sucesso."
