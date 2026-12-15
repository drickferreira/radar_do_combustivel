> **English summary:** Radar do Combustível is a free app to find fuel stations in Brazil by price, quality and proximity, built on official ANP (Brazilian fuel agency) data. TypeScript monorepo: React Native + Expo mobile app, Node.js/Fastify API designed for GCP Cloud Run, ANP data-ingestion ETL, Supabase PostgreSQL + PostGIS, Docker, automated tests and GitHub Actions CI.

# Radar do Combustível

App gratuito (Android/iOS) para localizar postos, consultar classificação e dados oficiais da ANP, preços, qualidade e fiscalizações.

**Princípio:** dados oficiais vêm da ANP; experiência, consolidação e funcionalidades adicionais são nossas.

## Premissa (até validação)

Custo zero: free tiers (GitHub Actions, GCP Cloud Run/GCS, Supabase Free, Expo). Sem serviços pagos até validação explícita do produto.

## Stack

| Camada | Tecnologia |
| --- | --- |
| App | React Native + Expo (TypeScript) |
| API | Node.js + Fastify → GCP Cloud Run |
| ETL | Cloud Run Jobs (Fase 1+) |
| Banco | Supabase PostgreSQL + PostGIS |
| CI | GitHub Actions |

## Monorepo

```
apps/mobile   # Expo
apps/api      # API Cloud Run
apps/etl      # Ingestão ANP (a partir da Fase 1)
packages/shared
docs/         # ADRs e fases
infra/        # Docker / SQL auxiliar
```

## Desenvolvimento local (backend primeiro)

Não publicamos Cloud Run nesta fase. Backend local via Docker:

```bash
cp .env.example .env
npm run docker:up
curl http://localhost:3000/health
# Swagger UI (NODE_ENV=development): http://localhost:3000/docs
```

O Compose sobe Postgres/PostGIS e um container Node que roda `npm install` + API com hot reload. Detalhes: [docs/dev-local.md](docs/dev-local.md).

Hot reload da API no host (opcional, se o `db` do Compose já estiver no ar):

```bash
npm install
npm run build -w @radar/shared
PORT=3000 npm run api:dev
```

App Expo (Fase 6 — mapa/lista/detalhe). MapLibre exige development build (não Expo Go):

```bash
npm run docker:up
cp apps/mobile/.env.example apps/mobile/.env   # device físico: IP da LAN
npm run mobile:start
# apps/mobile: npx expo run:android   # ou run:ios
```

ETL cadastro ANP (Fase 1):

```bash
npm run etl:cadastro:df   # smoke DF
npm run etl:cadastro      # Brasil (ETL_UF=ALL)
```

API postos (Fase 2–4):

```bash
curl 'http://localhost:3000/postos/nearby?lat=-15.7942&lng=-47.8825&radiusMeters=5000&limit=5&precoProduto=GASOLINA'
curl 'http://localhost:3000/postos/compare?ids=51,194&produto=GASOLINA&lat=-15.7942&lng=-47.8825'
curl 'http://localhost:3000/openapi.json'
```

ETL preços SHPC: `npm run etl:precos` · `npm run etl:precos:df`

Guia: [docs/dev-local.md](docs/dev-local.md) · [Fase 1](docs/fases/01-cadastro.md) · [Fase 2](docs/fases/02-api-postos.md) · [Fase 3](docs/fases/03-qualidade-score.md) · [Fase 4](docs/fases/04-precos-compare.md) · [Fase 5](docs/fases/05-hardening.md) · [Fase 6](docs/fases/06-app-expo.md) · [Fase 7](docs/fases/07-app-mvp.md)

Aceite HTTP do MVP backend: `npm run smoke:api`

## Documentação

- [Ambiente local Docker](docs/dev-local.md)
- [ADR 0001 — Stack](docs/adr/0001-stack.md)
- [Fase 0 — Fundação](docs/fases/00-fundacao.md)
- [Fase 6 — App mapa/lista/detalhe](docs/fases/06-app-expo.md)
- [Fase 7 — Comparar, rota e favoritos](docs/fases/07-app-mvp.md)

## Disclaimer

Dados de postos, qualidade, fiscalização e preços têm origem na ANP (dados abertos / API de revendedores / SHPC / PMQC). Este app **não substitui** o aplicativo oficial [ANP com VC - Postos](https://anpcomvcpostos.anp.gov.br/). Atrasos, amostragem e limitações dos dados abertos aplicam-se às informações exibidas.
