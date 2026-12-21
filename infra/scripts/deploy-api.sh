#!/usr/bin/env bash
# Deploy da API do Radar do Combustível no Cloud Run (Fase 8, custo zero).
#
# Pré-requisitos (uma vez, feitos por Adriano — nenhum segredo passa pelo chat):
#   1. Projeto no Google Cloud com billing ativado e alerta de orçamento.
#   2. Secret no Secret Manager com a connection string do Supabase em
#      modo transaction pooler (porta 6543), por exemplo:
#        printf '%s' 'postgresql://postgres.<ref>:<senha>@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?uselibpqcompat=true&sslmode=require' \
#          | gcloud secrets create radar-database-url --data-file=- --project=<projeto>
#      Para trocar o valor depois:
#        printf '%s' '<nova-string>' \
#          | gcloud secrets versions add radar-database-url --data-file=- --project=<projeto>
#
# Uso:
#   GCP_PROJECT_ID=meu-projeto bash infra/scripts/deploy-api.sh
#   DRY_RUN=1 bash infra/scripts/deploy-api.sh   # só mostra os comandos
#
# Variáveis opcionais: GCP_REGION (southamerica-east1), CLOUD_RUN_SERVICE (radar-api),
# ARTIFACT_REPO (radar), DATABASE_SECRET (radar-database-url),
# MAX_INSTANCES (1), MEMORY (256Mi), CPU (1), CONCURRENCY (40).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT_ID="${GCP_PROJECT_ID:-radar-do-combustivel}"
REGION="${GCP_REGION:-southamerica-east1}"
SERVICE="${CLOUD_RUN_SERVICE:-radar-api}"
REPO="${ARTIFACT_REPO:-radar}"
SECRET="${DATABASE_SECRET:-radar-database-url}"
MAX_INSTANCES="${MAX_INSTANCES:-1}"
MEMORY="${MEMORY:-256Mi}"
CPU="${CPU:-1}"
CONCURRENCY="${CONCURRENCY:-40}"
DRY_RUN="${DRY_RUN:-0}"

cd "$ROOT"

TAG="$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:${TAG}"

run() {
  if [ "$DRY_RUN" = "1" ]; then
    printf '+'
    printf ' %q' "$@"
    printf '\n'
  else
    "$@"
  fi
}

if [ "$DRY_RUN" != "1" ]; then
  command -v gcloud >/dev/null || { echo "gcloud não encontrado no PATH." >&2; exit 1; }

  if ! gcloud secrets describe "$SECRET" --project="$PROJECT_ID" >/dev/null 2>&1; then
    cat >&2 <<EOF
Secret "$SECRET" não existe no projeto "$PROJECT_ID".

Crie com a connection string do Supabase (transaction pooler, porta 6543),
colando o valor direto no seu terminal — nunca no chat nem no repositório:

  printf '%s' 'postgresql://postgres.<ref>:<senha>@<pooler-host>:6543/postgres?uselibpqcompat=true&sslmode=require' \\
    | gcloud secrets create $SECRET --data-file=- --project=$PROJECT_ID
EOF
    exit 1
  fi
fi

run gcloud config set project "$PROJECT_ID"
run gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com cloudbuild.googleapis.com --project="$PROJECT_ID"

if [ "$DRY_RUN" = "1" ]; then
  run gcloud artifacts repositories create "$REPO" \
    --repository-format=docker --location="$REGION" \
    --description="Radar do Combustível images" --project="$PROJECT_ID"
else
  gcloud artifacts repositories describe "$REPO" --location="$REGION" \
      --project="$PROJECT_ID" >/dev/null 2>&1 \
    || gcloud artifacts repositories create "$REPO" \
         --repository-format=docker \
         --location="$REGION" \
         --description="Radar do Combustível images" \
         --project="$PROJECT_ID"
fi

# A conta de serviço padrão do Cloud Run precisa ler os secrets
# (banco e chave do Resend do formulário de contato).
RESEND_SECRET="${RESEND_SECRET:-radar-resend-key}"
if [ "$DRY_RUN" = "1" ]; then
  for s in "$SECRET" "$RESEND_SECRET"; do
    run gcloud secrets add-iam-policy-binding "$s" \
      --member="serviceAccount:<numero-do-projeto>-compute@developer.gserviceaccount.com" \
      --role="roles/secretmanager.secretAccessor" --project="$PROJECT_ID"
  done
else
  PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
  for s in "$SECRET" "$RESEND_SECRET"; do
    gcloud secrets add-iam-policy-binding "$s" \
      --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
      --role="roles/secretmanager.secretAccessor" \
      --project="$PROJECT_ID" >/dev/null
  done
fi

# Build remoto no Cloud Build: o push local a partir do Cloud Shell foi
# recusado (connection refused ao Artifact Registry em 2026-12-21); o
# Cloud Build builda e publica a imagem por dentro do Google.
if [ "$DRY_RUN" = "1" ]; then
  run gcloud builds submit --config=/tmp/radar-cloudbuild.yaml --project="$PROJECT_ID" .
else
  cat > /tmp/radar-cloudbuild.yaml <<EOF
steps:
  - name: gcr.io/cloud-builders/docker
    args: [build, -f, apps/api/Dockerfile, -t, $IMAGE, .]
images:
  - $IMAGE
EOF
  gcloud builds submit --config=/tmp/radar-cloudbuild.yaml --project="$PROJECT_ID" .
fi

# Custo zero: escala a zero, teto baixo de instâncias e pool pequeno no
# Supabase. CORS liberado só para o hotsite (formulário de contato);
# o app nativo não usa CORS. RESEND_API_KEY vem do Secret Manager
# (secret radar-resend-key); CONTATO_EMAIL é o destino das mensagens.
run gcloud run deploy "$SERVICE" \
  --image="$IMAGE" \
  --region="$REGION" \
  --platform=managed \
  --allow-unauthenticated \
  --port=8080 \
  --memory="$MEMORY" \
  --cpu="$CPU" \
  --concurrency="$CONCURRENCY" \
  --timeout=30s \
  --min-instances=0 \
  --max-instances="$MAX_INSTANCES" \
  --set-secrets="DATABASE_URL=${SECRET}:latest,RESEND_API_KEY=${RESEND_SECRET}:latest" \
  --set-env-vars="NODE_ENV=production,DB_POOL_MAX=5,CORS_ORIGIN=https://drickferreira.github.io,CONTATO_EMAIL=drickferreira@gmail.com,RATE_LIMIT_MAX=120" \
  --project="$PROJECT_ID"

if [ "$DRY_RUN" = "1" ]; then
  echo "DRY_RUN: nada foi executado. Imagem seria $IMAGE"
  exit 0
fi

URL="$(gcloud run services describe "$SERVICE" --region="$REGION" \
  --project="$PROJECT_ID" --format='value(status.url)')"
echo "Deploy concluído: $URL"
echo "Health check:"
curl -fsS --max-time 30 "$URL/health" || {
  echo "Health check falhou — veja os logs: gcloud run services logs read $SERVICE --region=$REGION" >&2
  exit 1
}
echo
