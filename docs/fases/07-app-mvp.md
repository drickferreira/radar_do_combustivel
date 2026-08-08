# Fase 7 — Comparar, rota, favoritos e polish MVP

## Objetivo

Completar o fluxo front do MVP: comparar 2–3 postos, abrir rota nativa, favoritos locais, empty states e polish leve do mapa.

## O que entrou

- Carrinho de comparação (máx. 3) com CTAs no balão, lista e detalhe + barra flutuante
- Tela `/compare` consumindo `POST /postos/compare` (produto SHPC selecionável)
- **Como chegar** via `Linking` (`geo:` no Android / Apple Maps no iOS)
- Favoritos em AsyncStorage (`@radar/favorites`) + tela `/favorites`
- Debounce de ~500 ms no nearby ao mover o mapa
- Empty states (nearby, busca, favoritos, comparação &lt; 2)
- Tipos `PostoCompareResponseDto` + `SHPC_PRODUTOS` em `@radar/shared`

## Rotas

| Rota | Uso |
| --- | --- |
| `/` | Mapa/lista + barra Comparar + atalho Favoritos |
| `/compare` | Comparação lado a lado |
| `/favorites` | Favoritos locais |
| `/posto/:id` | Detalhe (+ Comparar / Favoritar / Como chegar) |
| `/posto/:id/fiscalizacoes` | Histórico (Fase 6) |

## Aceite

```bash
npm run docker:up
npm run build -w @radar/shared
npm run typecheck -w @radar/mobile
# emulador com development build:
# 1) adicionar 2–3 postos → Abrir comparação (preço/score)
# 2) Como chegar abre intent de mapas
# 3) Favoritar → tela Favoritos
# 4) empty states e pan com debounce
```

- [x] Comparar 2–3 postos via API
- [x] Como chegar (deep link nativo)
- [x] Favoritos locais persistidos
- [x] Empty states + debounce nearby
- [x] Typecheck mobile

## Prep de store (checklist, sem submit)

- [x] Texto de permissão de localização (`app.json` / expo-location)
- [x] Ícones em `apps/mobile/assets/`
- [ ] Conta Expo / EAS (quando for publicar)
- [ ] TestFlight / Play internal (Fase 8+)

## Fora de escopo

- Publicação nas stores
- Sync de favoritos na nuvem, push, offline cache, clustering
- Cloud Run
