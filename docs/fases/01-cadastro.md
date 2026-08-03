# Fase 1 — Modelo de dados e ingestão cadastral ANP

## Objetivo

Popular o Postgres/PostGIS local com o cadastro de revendedores de combustíveis da ANP (API de Revendedores).

## Escopo

- Schema: `postos`, `posto_produtos`, `etl_runs` (+ PostGIS)
- ETL: `GET /v1/combustivel` por UF, com paginação
- Upsert por CNPJ; geometria `geography(Point,4326)` quando lat/lon existem
- Execução via Docker Compose (`profile: etl`)

## Fora de escopo

- Endpoints HTTP de nearby (Fase 2)
- PMQC / fiscalização / preços
- App mobile
- GCS / Cloud Run

## Como rodar

Com a stack no ar (`docker compose up -d`):

```bash
# smoke rápido (só DF)
npm run etl:cadastro:df

# Brasil inteiro (demora alguns minutos; respeita ETL_DELAY_MS)
ETL_UF=ALL npm run etl:cadastro
```

Ou no host (db em `localhost:5433`):

```bash
npm install
npm run build -w @radar/shared
DATABASE_URL=postgresql://radar:radar@127.0.0.1:5433/radar ETL_UF=DF npm run etl:dev
```

## Aceite

- [x] Migration aplicada (`schema_migrations` contém `001_postos`)
- [x] `SELECT COUNT(*) FROM postos` > 0 (smoke DF: 390)
- [x] `SELECT COUNT(*) FROM postos WHERE geom IS NOT NULL` > 0
- [x] Nearby SQL funciona (postos a até 5 km do eixo de Brasília)
- [x] Carga nacional (`ETL_UF=ALL`): **45.615** postos (38.369 com geometria)

```sql
SELECT razao_social, uf, municipio,
       ST_Distance(geom, ST_SetSRID(ST_MakePoint(-47.8825, -15.7942), 4326)::geography) AS dist_m
FROM postos
WHERE geom IS NOT NULL
  AND ST_DWithin(geom, ST_SetSRID(ST_MakePoint(-47.8825, -15.7942), 4326)::geography, 5000)
ORDER BY dist_m
LIMIT 10;
```

## Fonte

- API: https://revendedoresapi.anp.gov.br/v1/combustivel
- Chave de negócio: CNPJ (14 dígitos)
