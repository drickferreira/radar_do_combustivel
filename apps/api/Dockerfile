# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/etl/package.json apps/etl/
COPY apps/mobile/package.json apps/mobile/

RUN npm ci --ignore-scripts \
  && npm run build -w @radar/shared \
  && npm run build -w @radar/api \
  && npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/apps/api ./apps/api

EXPOSE 8080
USER node
CMD ["node", "apps/api/dist/index.js"]
