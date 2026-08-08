# Desenvolvimento local — Docker Compose

Fluxo correto: **`docker compose up` executa o npm dentro do container**.  
Você não precisa rodar `npm install` / `npm run api:dev` no host para o backend.

O `apps/api/Dockerfile` é só para **imagem de produção** (Cloud Run), depois da validação local.

## Subir backend (API + Postgres/PostGIS)

Na raiz do monorepo:

```bash
cp .env.example .env
docker compose up
# ou em background:
docker compose up -d
docker compose logs -f api
```

Na primeira subida o container:

1. `npm install`
2. `npm run build -w @radar/shared`
3. `npm run api:dev` (hot reload com `tsx watch`)

Código montado em volume (`.:/app`) — editar arquivos no host reinicia a API.

- API: http://localhost:3000/
- Health: http://localhost:3000/health
- Ready: http://localhost:3000/ready
- Swagger UI (só com `NODE_ENV=development`): http://localhost:3000/docs
- OpenAPI: http://localhost:3000/openapi.json
- Smoke aceite: `npm run smoke:api`
- Postgres/PostGIS: `localhost:5433` (user/senha/db: `radar` / `radar` / `radar`)

Parar:

```bash
docker compose down
```

Apagar dados do banco **e** `node_modules` do volume Docker:

```bash
docker compose down -v
```

## ETL cadastro ANP (Fase 1)

```bash
# smoke (DF)
docker compose --profile etl run --rm -e ETL_UF=DF etl

# Brasil inteiro
docker compose --profile etl run --rm -e ETL_UF=ALL etl
```

Atalhos npm: `npm run etl:cadastro:df` · `npm run etl:cadastro`

## API no host (opcional)

Só se quiser debugar fora do container, com o `db` do Compose no ar:

```bash
npm install
npm run build -w @radar/shared
DATABASE_URL=postgresql://radar:radar@127.0.0.1:5433/radar PORT=3000 npm run api:dev
```

## API postos (Fase 2)

```bash
curl 'http://localhost:3000/postos/nearby?lat=-15.7942&lng=-47.8825&radiusMeters=5000&limit=5'
curl 'http://localhost:3000/postos?uf=DF&limit=5'
curl 'http://localhost:3000/openapi.json'
```

Aponte a base URL da API para a máquina local (ex.: `http://10.0.2.2:3000` no emulador Android, ou o IP da LAN no device). Cloud Run não é necessário nesta fase.

## App Expo (Fase 6)

MapLibre Native **não** funciona no Expo Go — use development build:

```bash
npm run docker:up
cp apps/mobile/.env.example apps/mobile/.env
npm run mobile:start
# em apps/mobile:
npx expo run:android   # ou: npx expo run:ios
```

Detalhes e aceite: [docs/fases/06-app-expo.md](fases/06-app-expo.md) · [Fase 7](fases/07-app-mvp.md).
