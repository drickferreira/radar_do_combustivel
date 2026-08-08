# Fase 6 — App Expo: mapa, lista e detalhe

## Objetivo

Consumir a API local (nearby, busca, detalhe) com fluxo visual básico: **mapa + lista + detalhe**, usando dados cadastrais, score e preço já expostos pelo backend MVP.

## O que entrou

- Expo Router (stack: home, busca modal, detalhe)
- `expo-location` + permissão “quando em uso”
- MapLibre Native (`@maplibre/maplibre-react-native`) + estilo OSM gratuito (OpenFreeMap)
- Cliente HTTP tipado com DTOs de `@radar/shared`
- `EXPO_PUBLIC_API_URL` (emulador Android default `http://10.0.2.2:3000`)
- Telas: mapa/lista com nearby (`precoProduto=GASOLINA`), busca UF/q, detalhe (score, preços SHPC, produtos, resumo qualidade)
- Pins por faixa de score (verde/amarelo/vermelho/cinza), legenda e área de toque ampliada
- Nova busca de postos pelo centro visível após mover o mapa
- Clique no pin abre balão (nome, nota, endereço) com botão **Detalhes**
- Destaque de fiscalização no detalhe + tela `/posto/:id/fiscalizacoes` (filtro de infrações)

## Como rodar

Backend (obrigatório):

```bash
npm run docker:up
curl -s http://localhost:3000/ready
```

App (MapLibre **não** roda no Expo Go — precisa de development build):

```bash
cp apps/mobile/.env.example apps/mobile/.env   # ajuste a URL se device físico
npm run mobile:start
# em outro terminal, na pasta apps/mobile:
npx expo run:android   # ou: npx expo run:ios
```

| Alvo | `EXPO_PUBLIC_API_URL` |
| --- | --- |
| Emulador Android | `http://10.0.2.2:3000` (default se env vazio) |
| Simulador iOS | `http://localhost:3000` (default) |
| Device físico | `http://<IP-LAN>:3000` |

## API consumida

| Método | Path | Uso |
| --- | --- | --- |
| GET | `/postos/nearby` | Mapa + lista (raio 5 km, preço GASOLINA) |
| GET | `/postos` | Busca por `q` / `uf` |
| GET | `/postos/:id` | Detalhe |

Contrato: `http://localhost:3000/openapi.json` · tipos em `@radar/shared`.

## Aceite

```bash
npm run docker:up
npm run typecheck -w @radar/mobile
# build nativo + fluxo manual:
# 1) pins no mapa / lista por distância
# 2) toque → detalhe com score e preços
# 3) Buscar → UF/razão → detalhe
```

- [x] Nearby no mapa (pins por score, atualizados ao mover) e na lista
- [x] Detalhe com score, preços SHPC e disclaimer
- [x] Busca por UF / razão social
- [x] Base URL configurável por plataforma
- [x] Typecheck mobile (`tsc --noEmit`)

## Fora de escopo (Fase 7+)

- Comparar na UI, “como chegar”, favoritos locais
- Polish / empty states avançados / prep de store
- Cloud Run, push, offline cache
