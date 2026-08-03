# Fase 0 — Fundação

## Objetivo

Monorepo, CI, ADR, hello API e app Expo — custo zero.

## Escopo

- Estrutura `apps/*`, `packages/shared`, `docs`, `infra`
- `.gitignore` protegendo `keys/` e secrets
- API Fastify com `GET /health` e `GET /`
- Dockerfile da API (Cloud Run)
- App Expo TypeScript mínimo
- GitHub Actions: lint + typecheck
- ADR de stack e disclaimer ANP no README

## Fora de escopo

- Schema PostGIS / ETL ANP (Fase 1)
- Deploy automático contínuo (secrets + pipeline de deploy podem ser configurados ao final desta fase)
- Mapas, preços, score

## Aceite (ajustado — local first)

- [x] Monorepo instalável com `npm install`
- [x] `npm run typecheck` e CI configurados
- [x] `docker compose` sobe API + PostGIS local (`GET /health`)
- [ ] App Expo validado depois (aponta para API local) — não bloqueia backend
- [ ] Cloud Run — **adiado** até validação local

## Infra já provisionada (manual; nuvem para depois)

| Recurso | Valor |
| --- | --- |
| GitHub | `https://github.com/drickferreira/radar_do_combustivel` |
| GCP project | `radar-do-combustivel` (sem deploy ainda) |
| GCS bucket | `radar-do-combustivel` |
| Supabase | `https://etnbtdudujikyqcuhzgp.supabase.co` (`ca-central-1`) — opcional nas primeiras iterações; Compose usa PostGIS local |
| SA deploy | `radar-ci-deploy` (JSON em `keys/`, não versionado) |

## Secrets GitHub

Não necessários enquanto o fluxo for só local. Deploy/CI de nuvem fica pós-validação.
