# Fase 3 — Qualidade, fiscalização e score (backend)

## Objetivo

Ingerir PMQC + fiscalização ANP, calcular score derivado e expor na API.

## ETL

```bash
# PMQC (últimos N meses) + fiscalização 2019+ + score
npm run etl:qualidade

# ou jobs isolados
ETL_JOB=pmqc PMQC_MONTHS=6 docker compose --profile etl run --rm etl
ETL_JOB=fiscalizacao docker compose --profile etl run --rm etl
ETL_JOB=score docker compose --profile etl run --rm etl
```

## Score (`anp-like-v1-fiscalizacao`)

- Peso 2: infrações (auto infração/interdição/apreensão) nos últimos 2 anos
- Peso 1: idem entre 2 e 5 anos
- `score = clamp(5 - penalty*0.5, 0, 5)`
- PMQC aberto **não** penaliza (só amostras conformes)
- Disclaimer no payload; não substitui ANP com VC

## API

| Path | Descrição |
| --- | --- |
| `GET /postos/nearby` | inclui `score` |
| `GET /postos/:id` | inclui `score` + `scoreDetail` |
| `GET /postos/:id/fiscalizacoes` | histórico |
| `GET /postos/:id/pmqc` | amostras/ensaios conformes |

## Aceite (local, 2026-08-03)

- [x] Migration `002_qualidade`
- [x] PMQC ingerido (`pmqc_amostras` ≈ 4018 amostras / mês 2026-05; fallback local `data/pmqc/` quando gov.br responde 401 no container)
- [x] Fiscalização ingerida (`fiscalizacoes` ≈ 232024)
- [x] Scores calculados (`posto_scores` ≈ 45615, fórmula `anp-like-v1-fiscalizacao`)
- [x] Endpoints `/postos/:id`, `/fiscalizacoes`, `/pmqc` com score + disclaimer

### Nota PMQC

Downloads HTTP do container Docker podem receber **401** do gov.br. Preferir arquivos em `data/pmqc/pmqc_YYYY_MM.json` (baixar no host) e `data/fisc/dados-fisc-a-partir-2019.xlsx`.
