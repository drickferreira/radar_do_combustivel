-- Fase 4: preços SHPC (série histórica / amostragem LPC — não é tempo real)
CREATE TABLE IF NOT EXISTS posto_precos (
  id BIGSERIAL PRIMARY KEY,
  cnpj TEXT NOT NULL,
  posto_id BIGINT REFERENCES postos (id) ON DELETE SET NULL,
  produto TEXT NOT NULL,
  data_coleta DATE NOT NULL,
  valor_venda NUMERIC(10, 3) NOT NULL,
  valor_compra NUMERIC(10, 3),
  unidade TEXT,
  bandeira TEXT,
  uf CHAR(2),
  municipio TEXT,
  source_semester TEXT NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT posto_precos_unique UNIQUE (cnpj, produto, data_coleta)
);

CREATE INDEX IF NOT EXISTS posto_precos_cnpj_idx ON posto_precos (cnpj);
CREATE INDEX IF NOT EXISTS posto_precos_posto_id_idx ON posto_precos (posto_id);
CREATE INDEX IF NOT EXISTS posto_precos_produto_data_idx ON posto_precos (produto, data_coleta DESC);
CREATE INDEX IF NOT EXISTS posto_precos_posto_produto_data_idx
  ON posto_precos (posto_id, produto, data_coleta DESC);
