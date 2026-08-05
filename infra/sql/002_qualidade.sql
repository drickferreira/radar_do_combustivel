-- Fase 3: qualidade (PMQC), fiscalização e score derivado
-- Cadastro do posto vive em `postos`; fatos não duplicam endereço/razão/bandeira/UF.

CREATE TABLE IF NOT EXISTS fisc_segmentos (
  id SMALLSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  CONSTRAINT fisc_segmentos_nome_unique UNIQUE (nome)
);

CREATE TABLE IF NOT EXISTS fisc_procedimentos (
  id SMALLSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  CONSTRAINT fisc_procedimentos_nome_unique UNIQUE (nome)
);

CREATE TABLE IF NOT EXISTS pmqc_amostras (
  id BIGSERIAL PRIMARY KEY,
  amostra_codigo TEXT NOT NULL,
  cnpj TEXT NOT NULL,
  posto_id BIGINT REFERENCES postos (id) ON DELETE SET NULL,
  data_coleta DATE,
  grupo_produto TEXT,
  produto TEXT,
  source_year INTEGER NOT NULL,
  source_month INTEGER NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pmqc_amostras_unique UNIQUE (amostra_codigo, source_year, source_month)
);

CREATE INDEX IF NOT EXISTS pmqc_amostras_cnpj_idx ON pmqc_amostras (cnpj);
CREATE INDEX IF NOT EXISTS pmqc_amostras_posto_id_idx ON pmqc_amostras (posto_id);
CREATE INDEX IF NOT EXISTS pmqc_amostras_data_idx ON pmqc_amostras (data_coleta);

CREATE TABLE IF NOT EXISTS pmqc_ensaios (
  id BIGSERIAL PRIMARY KEY,
  amostra_id BIGINT NOT NULL REFERENCES pmqc_amostras (id) ON DELETE CASCADE,
  ensaio TEXT NOT NULL,
  resultado TEXT,
  unidade TEXT,
  conforme BOOLEAN,
  CONSTRAINT pmqc_ensaios_unique UNIQUE (amostra_id, ensaio)
);

CREATE TABLE IF NOT EXISTS fiscalizacoes (
  id BIGSERIAL PRIMARY KEY,
  cnpj TEXT NOT NULL,
  posto_id BIGINT REFERENCES postos (id) ON DELETE SET NULL,
  data_df DATE NOT NULL DEFAULT '1970-01-01',
  numero_documento TEXT NOT NULL DEFAULT '',
  segmento_id SMALLINT REFERENCES fisc_segmentos (id),
  procedimento_id SMALLINT NOT NULL REFERENCES fisc_procedimentos (id),
  resultado TEXT NOT NULL DEFAULT '',
  is_infracao BOOLEAN NOT NULL DEFAULT false,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fiscalizacoes_unique UNIQUE (cnpj, numero_documento, procedimento_id, resultado, data_df)
);

CREATE INDEX IF NOT EXISTS fiscalizacoes_cnpj_idx ON fiscalizacoes (cnpj);
CREATE INDEX IF NOT EXISTS fiscalizacoes_posto_id_idx ON fiscalizacoes (posto_id);
CREATE INDEX IF NOT EXISTS fiscalizacoes_data_idx ON fiscalizacoes (data_df);
CREATE INDEX IF NOT EXISTS fiscalizacoes_infracao_idx ON fiscalizacoes (is_infracao) WHERE is_infracao;
CREATE INDEX IF NOT EXISTS fiscalizacoes_segmento_idx ON fiscalizacoes (segmento_id);
CREATE INDEX IF NOT EXISTS fiscalizacoes_procedimento_idx ON fiscalizacoes (procedimento_id);

-- Score Radar alinhado à fórmula publicada do ANP com VC (0–5; open data)
CREATE TABLE IF NOT EXISTS posto_scores (
  posto_id BIGINT PRIMARY KEY REFERENCES postos (id) ON DELETE CASCADE,
  score NUMERIC(4, 1) NOT NULL,
  penalty NUMERIC(8, 2) NOT NULL DEFAULT 0,
  formula_version TEXT NOT NULL,
  infracoes_2y INTEGER NOT NULL DEFAULT 0,
  infracoes_2a5y INTEGER NOT NULL DEFAULT 0,
  amostras_2y INTEGER NOT NULL DEFAULT 0,
  amostras_2a5y INTEGER NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS posto_scores_score_idx ON posto_scores (score);
