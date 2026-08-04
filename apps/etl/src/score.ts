import type { Pool } from 'pg';

/** Fórmula v1 alinhada à metodologia divulgada pela ANP (pesos por recência).
 * PMQC aberto = cadastro positivo (só conformes) → não entra como penalidade.
 * Score derivado principalmente de fiscalizações classificadas como infração.
 */
export const SCORE_FORMULA_VERSION = 'anp-like-v1-fiscalizacao';

export const SCORE_DISCLAIMER =
  'Nota derivada pelo Radar a partir de dados abertos de fiscalização da ANP (últimos 5 anos). ' +
  'Não substitui a nota oficial do app ANP com VC - Postos. O PMQC aberto publica apenas amostras conformes, ' +
  'portanto não entra como penalidade nesta versão. Autuações podem não ser definitivas.';

type AggRow = {
  posto_id: string;
  infracoes_2y: string;
  infracoes_2a5y: string;
};

export function computeScore(
  infracoes2y: number,
  infracoes2a5y: number,
): { score: number; penalty: number } {
  const penalty = infracoes2y * 2 + infracoes2a5y * 1;
  const score = Math.max(0, Math.min(5, Math.round((5 - penalty * 0.5) * 10) / 10));
  return { score, penalty };
}

export async function computeScores(pool: Pool): Promise<number> {
  // Garante linha neutra (5.0) para postos sem infração
  await pool.query(
    `
    INSERT INTO posto_scores (
      posto_id, score, penalty, formula_version,
      infracoes_2y, infracoes_2a5y, details, disclaimer, computed_at
    )
    SELECT
      p.id, 5.0, 0, $1, 0, 0,
      jsonb_build_object('source', 'default_no_infractions'),
      $2, now()
    FROM postos p
    ON CONFLICT (posto_id) DO NOTHING
    `,
    [SCORE_FORMULA_VERSION, SCORE_DISCLAIMER],
  );

  const { rows } = await pool.query<AggRow>(
    `
    SELECT
      p.id AS posto_id,
      COUNT(*) FILTER (
        WHERE f.is_infracao
          AND f.data_df >= (CURRENT_DATE - INTERVAL '2 years')
      )::text AS infracoes_2y,
      COUNT(*) FILTER (
        WHERE f.is_infracao
          AND f.data_df < (CURRENT_DATE - INTERVAL '2 years')
          AND f.data_df >= (CURRENT_DATE - INTERVAL '5 years')
      )::text AS infracoes_2a5y
    FROM postos p
    JOIN fiscalizacoes f ON f.posto_id = p.id
    WHERE f.is_infracao
      AND f.data_df >= (CURRENT_DATE - INTERVAL '5 years')
    GROUP BY p.id
    `,
  );

  let updated = 0;
  for (const row of rows) {
    const i2 = Number(row.infracoes_2y);
    const i25 = Number(row.infracoes_2a5y);
    const { score, penalty } = computeScore(i2, i25);
    await pool.query(
      `
      INSERT INTO posto_scores (
        posto_id, score, penalty, formula_version,
        infracoes_2y, infracoes_2a5y, details, disclaimer, computed_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,now())
      ON CONFLICT (posto_id) DO UPDATE SET
        score = EXCLUDED.score,
        penalty = EXCLUDED.penalty,
        formula_version = EXCLUDED.formula_version,
        infracoes_2y = EXCLUDED.infracoes_2y,
        infracoes_2a5y = EXCLUDED.infracoes_2a5y,
        details = EXCLUDED.details,
        disclaimer = EXCLUDED.disclaimer,
        computed_at = now()
      `,
      [
        row.posto_id,
        score,
        penalty,
        SCORE_FORMULA_VERSION,
        i2,
        i25,
        JSON.stringify({
          weights: { infracao_2y: 2, infracao_2a5y: 1, amostra_nc: 'n/a-open-data' },
          mapping: 'score = clamp(5 - penalty*0.5, 0, 5)',
        }),
        SCORE_DISCLAIMER,
      ],
    );
    updated += 1;
  }

  // Recalcula defaults para quem não tem infração (garante 5.0 atualizado)
  await pool.query(
    `
    UPDATE posto_scores s
    SET score = 5.0, penalty = 0, infracoes_2y = 0, infracoes_2a5y = 0,
        formula_version = $1, disclaimer = $2, computed_at = now(),
        details = jsonb_build_object('source', 'default_no_infractions')
    WHERE NOT EXISTS (
      SELECT 1 FROM fiscalizacoes f
      WHERE f.posto_id = s.posto_id
        AND f.is_infracao
        AND f.data_df >= (CURRENT_DATE - INTERVAL '5 years')
    )
    `,
    [SCORE_FORMULA_VERSION, SCORE_DISCLAIMER],
  );

  return updated;
}
