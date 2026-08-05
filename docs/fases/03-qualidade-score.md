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

## Score (`anp-vc-open-v1`)

Alinhado à fórmula publicada do ANP com VC (nota **0–5**), com proxy em dados abertos:

```
Nota = 5 − (2×Inf₀₋₂ + 1×Inf₂₋₅ + 1×Am₀₋₂ + 0,5×Am₂₋₅)   // clamp [0, 5]
```

- Conta **documentos distintos** (não cada linha do Excel)
- Infrações: `is_infracao` + vício qualidade/quantidade no resultado (sem docs já contados como amostra NC)
- Amostras NC: proxy via fiscalização (“amostra … reprovada” / fora de especificação) — PMQC aberto só traz conformes
- Copy/disclaimer fica no app

## Modelo de armazenamento

- `fisc_segmentos` / `fisc_procedimentos` — dimensões; fato guarda só IDs
- `fiscalizacoes` — sem UF/município/bairro/endereço/agente (usa `postos`)
- `pmqc_amostras` — sem UF/município/razão/bandeira (cadastro em `postos`)

## API

| Path | Descrição |
| --- | --- |
| `GET /postos/nearby` | inclui `score` |
| `GET /postos/:id` | inclui `score` + `scoreDetail` |
| `GET /postos/:id/fiscalizacoes` | histórico |
| `GET /postos/:id/pmqc` | amostras/ensaios conformes |

## Aceite (local, 2026-08-04 — schema normalizado + `anp-vc-open-v1`)

- [x] Migration `002_qualidade` (dims + sem cadastro redundante) + `004_score_amostras`
- [x] PMQC ingerido (`pmqc_amostras` ≈ 23095)
- [x] Fiscalização ingerida (`fiscalizacoes` ≈ 232024; `fisc_segmentos` ≈ 35; `fisc_procedimentos` = 11)
- [x] Scores calculados (`posto_scores` = 45625, fórmula `anp-vc-open-v1`, escala 0–5)
- [x] Endpoints `/postos/:id`, `/fiscalizacoes`, `/pmqc` com score

### Nota PMQC

Downloads HTTP do container Docker podem receber **401** do gov.br. Preferir arquivos em `data/pmqc/pmqc_YYYY_MM.json` (baixar no host) e `data/fisc/dados-fisc-a-partir-2019.xlsx`.
