# Fase 2 — API de proximidade, detalhe e busca (HTTP)

## Objetivo

Expor o cadastro ANP via API REST local (sem app mobile).

## Endpoints

| Método | Path | Descrição |
| --- | --- | --- |
| GET | `/health` | Status + database up/down |
| GET | `/openapi.json` | Contrato OpenAPI mínimo |
| GET | `/postos/nearby?lat=&lng=&radiusMeters=&limit=&uf=&bandeira=` | Postos próximos (PostGIS) |
| GET | `/postos?cnpj=&uf=&municipio=&bandeira=&q=&produto=` | Busca/filtros (exige ≥1 filtro) |
| GET | `/postos/:id` | Detalhe + produtos |

## Aceite

```bash
curl -s 'http://localhost:3000/health' | jq .
curl -s 'http://localhost:3000/postos/nearby?lat=-15.7942&lng=-47.8825&radiusMeters=5000&limit=5' | jq .
curl -s 'http://localhost:3000/postos?uf=DF&limit=3' | jq .
# pegue um id do nearby e:
curl -s 'http://localhost:3000/postos/ID' | jq .
```

- [x] Nearby ordenado por distância
- [x] Detalhe com produtos
- [x] Busca por UF/CNPJ/razão/bandeira/produto
- [x] Cache-Control curto + rate limit simples (120 req/min/IP)
- [x] OpenAPI em `/openapi.json`

## Fora de escopo

- UI mobile (Fase 6+)
- Score / PMQC / preços
