# ADR 0001 — Stack e premissas de custo

## Status

Aceito (Fase 0)

## Contexto

Greenfield para o app Radar do Combustível. Precisamos de app Android/iOS, API própria (CORS/CORP da ANP impede chamada browser-only), Postgres com geo (PostGIS) e ingestão de dados abertos da ANP — com **custo zero até validação**.

## Decisão

- **Mobile:** React Native + Expo + TypeScript
- **API:** Node.js + Fastify + TypeScript em **GCP Cloud Run** (`us-central1`)
- **ETL:** Cloud Run Jobs / one-shot; agendamento inicial via **GitHub Actions cron**
- **Arquivos raw ANP:** GCS bucket `radar-do-combustivel`
- **Banco (local):** Docker Compose com `postgis/postgis` na porta host `5433`
- **Banco (nuvem, depois):** Supabase Free PostgreSQL + PostGIS (`ca-central-1`)
- **Deploy Cloud Run:** adiado até validação local do backend
- **Mapas (MVP):** MapLibre + OSM; rotas via deep link nativo (Maps/Waze/Apple)
- **Favoritos (MVP):** armazenamento local no device
- **CI:** GitHub Actions (lint/typecheck); sem deploy automático nesta fase
- **Monorepo:** npm workspaces

## Consequências

- Familiaridade JS/TS no app e na API
- Free tiers cobrem MVP de baixo tráfego; budget alert no GCP obrigatório
- Supabase Free pode pausar por inatividade → keep-alive via Actions (Fase 0/6)
- Score 0–5 oficial do ANP com VC não tem API pública → fórmula publicada reproduzida com open data (`anp-vc-open-v1`); copy no app (Fase 3)
- Data API do Supabase desabilitada no projeto; acesso ao DB só via connection string na API/ETL
