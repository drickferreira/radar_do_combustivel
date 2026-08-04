# Fase 4 — Preços SHPC e comparação (backend)

## Objetivo

Ingerir a Série Histórica de Preços de Combustíveis (SHPC/ANP), expor último preço / histórico e comparar 2–3 postos.

## Fonte

- Semestral: `ca-YYYY-01.zip` / `ca-YYYY-02.zip` (combustíveis automotivos)
- CSV `;`, data `DD/MM/YYYY`, valor com vírgula
- **Amostragem LPC** — não é preço em tempo real de todos os postos
- Fallback local: `data/shpc/ca-YYYY-SS.zip`

## ETL

```bash
# Brasil (último semestre disponível)
npm run etl:precos

# smoke DF
npm run etl:precos:df

# variáveis
# SHPC_SEMESTERS=1
# SHPC_UF=DF|ALL
```

## API

| Path | Descrição |
| --- | --- |
| `GET /postos/nearby?precoProduto=GASOLINA` | inclui último preço do produto |
| `GET /postos/:id` | inclui `precos` (último por produto) |
| `GET /postos/:id/precos` | histórico |
| `GET`/`POST /postos/compare` | 2–3 postos: preço, score, distância |

Produtos: `GASOLINA`, `GASOLINA ADITIVADA`, `ETANOL`, `DIESEL`, `DIESEL S10`, `GNV`.

## Aceite (local, 2026-08-03)

- [x] Migration `003_precos`
- [x] SHPC ingerido (`posto_precos` ≈ 422k coletas / ~8k CNPJs; semestre `2026-01`)
- [x] Detalhe e `/precos` com disclaimer
- [x] `/postos/compare` com 2–3 ids (preço + score + distância)

### Nota

SHPC é **amostral** (LPC): muitos postos do cadastro não têm preço no semestre. Preferir `data/shpc/ca-YYYY-SS.zip` se o download remoto falhar.
