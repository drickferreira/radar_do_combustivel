#!/usr/bin/env bash
# Smoke HTTP do contrato MVP backend (Fase 5).
# Uso: ./scripts/smoke-api.sh [BASE_URL]
set -euo pipefail

BASE="${1:-http://localhost:3000}"

json() { python3 -m json.tool >/dev/null; }

echo "== $BASE/health =="
curl -sf "$BASE/health" | tee /tmp/radar-health.json | json
python3 - <<'PY'
import json
h=json.load(open('/tmp/radar-health.json'))
assert h.get('database')=='up', h
assert h.get('status')=='ok', h
print('health ok')
PY

echo "== $BASE/ready =="
curl -sf "$BASE/ready" | json

echo "== openapi paths =="
curl -sf "$BASE/openapi.json" | tee /tmp/radar-openapi.json | json
python3 - <<'PY'
import json
spec=json.load(open('/tmp/radar-openapi.json'))
need=['/health','/ready','/postos/nearby','/postos/compare','/postos/{id}','/postos/{id}/precos','/postos/{id}/fiscalizacoes','/postos/{id}/pmqc']
missing=[p for p in need if p not in spec.get('paths',{})]
assert not missing, missing
print('openapi ok', len(spec['paths']), 'paths')
PY

echo "== nearby =="
curl -sf "$BASE/postos/nearby?lat=-15.7942&lng=-47.8825&radiusMeters=5000&limit=3&precoProduto=GASOLINA" | tee /tmp/radar-nearby.json | json
python3 - <<'PY'
import json
d=json.load(open('/tmp/radar-nearby.json'))
assert d.get('count',0)>=1, d
print('nearby', d['count'])
PY

echo "== search DF =="
curl -sf "$BASE/postos?uf=DF&limit=2" | json >/dev/null

echo "== compare (amostra DF com preço) =="
curl -sf "$BASE/postos/compare?ids=51,194&produto=GASOLINA&lat=-15.7942&lng=-47.8825" | tee /tmp/radar-compare.json | json
python3 - <<'PY'
import json
d=json.load(open('/tmp/radar-compare.json'))
assert d.get('count')==2, d
assert d.get('disclaimer'), d
print('compare ok')
PY

echo "== validation 400 =="
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/postos/nearby")
test "$code" = "400"

echo "SMOKE OK"
