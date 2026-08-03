-- Radar do Combustível — Fase 1: cadastro de postos (PostGIS)
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS postos (
  id BIGSERIAL PRIMARY KEY,
  codigo_simp TEXT,
  cnpj TEXT NOT NULL,
  autorizacao TEXT,
  razao_social TEXT NOT NULL,
  endereco TEXT,
  complemento TEXT,
  bairro TEXT,
  cep TEXT,
  uf CHAR(2) NOT NULL,
  municipio TEXT NOT NULL,
  bandeira TEXT,
  data_publicacao DATE,
  data_vinculacao DATE,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom geography(Point, 4326),
  validacao_geo TEXT,
  status_sigaf TEXT,
  srid TEXT,
  src TEXT,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT postos_cnpj_key UNIQUE (cnpj)
);

CREATE INDEX IF NOT EXISTS postos_geom_gix ON postos USING GIST (geom);
CREATE INDEX IF NOT EXISTS postos_uf_idx ON postos (uf);
CREATE INDEX IF NOT EXISTS postos_municipio_idx ON postos (municipio);
CREATE INDEX IF NOT EXISTS postos_codigo_simp_idx ON postos (codigo_simp);
CREATE INDEX IF NOT EXISTS postos_bandeira_idx ON postos (bandeira);

CREATE TABLE IF NOT EXISTS posto_produtos (
  id BIGSERIAL PRIMARY KEY,
  posto_id BIGINT NOT NULL REFERENCES postos (id) ON DELETE CASCADE,
  produto TEXT NOT NULL,
  tancagem NUMERIC,
  unid_medida_tancagem TEXT,
  qtde_bicos INTEGER,
  CONSTRAINT posto_produtos_unique UNIQUE (posto_id, produto)
);

CREATE INDEX IF NOT EXISTS posto_produtos_posto_id_idx ON posto_produtos (posto_id);

CREATE TABLE IF NOT EXISTS etl_runs (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL,
  scope TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'running',
  records_upserted INTEGER NOT NULL DEFAULT 0,
  records_skipped INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
