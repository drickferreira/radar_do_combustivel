#!/usr/bin/env bash
# Deploy hello API to Cloud Run (free-tier friendly region).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT_ID="${GCP_PROJECT_ID:-radar-do-combustivel}"
REGION="${GCP_REGION:-us-central1}"
SERVICE="${CLOUD_RUN_SERVICE:-radar-api}"
REPO="${ARTIFACT_REPO:-radar}"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:fase0"

cd "$ROOT"

gcloud config set project "$PROJECT_ID"
gcloud artifacts repositories describe "$REPO" --location="$REGION" >/dev/null 2>&1 \
  || gcloud artifacts repositories create "$REPO" \
       --repository-format=docker \
       --location="$REGION" \
       --description="Radar do Combustível images"

gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet

docker build -f apps/api/Dockerfile -t "$IMAGE" .
docker push "$IMAGE"

gcloud run deploy "$SERVICE" \
  --image="$IMAGE" \
  --region="$REGION" \
  --platform=managed \
  --allow-unauthenticated \
  --port=8080 \
  --memory=256Mi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=2 \
  --project="$PROJECT_ID"

echo "Deployed. Health:"
gcloud run services describe "$SERVICE" --region="$REGION" --format='value(status.url)'
