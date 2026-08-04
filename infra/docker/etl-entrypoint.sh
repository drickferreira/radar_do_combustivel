#!/bin/sh
set -eu

echo "[radar-etl] npm install..."
npm install

echo "[radar-etl] build @radar/shared..."
npm run build -w @radar/shared

echo "[radar-etl] running job ETL_JOB=${ETL_JOB:-cadastro} ETL_UF=${ETL_UF:-ALL}..."
exec npm run start -w @radar/etl
