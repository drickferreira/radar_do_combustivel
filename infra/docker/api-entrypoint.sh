#!/bin/sh
set -eu

echo "[radar-api] npm install..."
npm install

echo "[radar-api] build @radar/shared..."
npm run build -w @radar/shared

echo "[radar-api] starting API (tsx watch) on ${HOST:-0.0.0.0}:${PORT:-8080}..."
exec npm run api:dev
