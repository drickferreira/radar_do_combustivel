# Fase 5 — Hardening do backend e aceite HTTP

## Objetivo

Fechar o **MVP backend**: contrato HTTP estável, saúde/prontidão, limites e docs para o front (Fase 6+) consumir.

## O que entrou

- `createApp()` testável (`inject`)
- Helmet + CORS + `@fastify/rate-limit` (env)
- `/health` → `ok` | `degraded` + `database`
- `/ready` → 200/503
- Erros padronizados `{ error, statusCode }`
- OpenAPI 0.5.0 fechado para o MVP de leitura
- Testes unitários + contrato; smoke local `scripts/smoke-api.sh`

## Variáveis

| Var | Default | Uso |
| --- | --- | --- |
| `NODE_ENV` | `production` | `development` liga `/docs` |
| `CORS_ORIGIN` | off (dev: on) | `true` / `false` / origin |
| `RATE_LIMIT_MAX` | `120` | req / janela |
| `RATE_LIMIT_WINDOW` | `1 minute` | janela |
| `BODY_LIMIT_BYTES` | `1048576` | body |
| `REQUEST_TIMEOUT_MS` | `30000` | timeout |

## Aceite HTTP

```bash
npm run docker:up
./scripts/smoke-api.sh
# ou: npm run smoke:api
```

Checklist:

- [x] `/health` com DB up
- [x] `/ready` 200
- [x] OpenAPI cobre nearby, detalhe, qualidade, preços, compare
- [x] Validação 400 (nearby/compare/search)
- [x] Rate limit / headers de segurança ativos
- [x] Swagger só em `NODE_ENV=development`
- [x] Testes + coverage (`npm run test:coverage`); integração API com Postgres no CI

## Free-tier / infra (decisão)

| Item | Decisão até validação de produto |
| --- | --- |
| Runtime API + DB | **Docker Compose local** (custo R$ 0) |
| Supabase | projeto já criado; **não é requisito** do MVP backend local — ligar depois se quiser sync remoto |
| Cloud Run / GCS | adiados (Fase 9+) |
| CI | GitHub Actions free: typecheck + testes + PostGIS service (integração API) |

**Backend MVP pronto** para o front apontar em `http://localhost:3000` (emulador: `10.0.2.2:3000`).
