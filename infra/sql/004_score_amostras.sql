-- Contadores de amostras NC no score (fórmula ANP 0–5)
ALTER TABLE posto_scores
  ADD COLUMN IF NOT EXISTS amostras_2y INTEGER NOT NULL DEFAULT 0;

ALTER TABLE posto_scores
  ADD COLUMN IF NOT EXISTS amostras_2a5y INTEGER NOT NULL DEFAULT 0;
