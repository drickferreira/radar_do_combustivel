import type { Pool } from 'pg';

/**
 * Score alinhado à fórmula publicada do ANP com VC (nota 0–5).
 *
 * Nota = 5 − (2×Inf₀₋₂ + 1×Inf₂₋₅ + 1×Am₀₋₂ + 0,5×Am₂₋₅), clamp [0, 5]
 *
 * Contagem por documento distinto (não por linha do Excel aberto).
 * - Infrações: docs com is_infracao e vício de qualidade/quantidade no resultado,
 *   excluindo docs já contados como amostra NC (evita double-count no open data).
 * - Amostras NC: docs com “amostra … reprovada” / fora de especificação
 *   (PMQC aberto só traz conformes, então a proxy é a fiscalização).
 */
export const SCORE_FORMULA_VERSION = 'anp-vc-open-v1';

type AggRow = {
  posto_id: string;
  infracoes_2y: string;
  infracoes_2a5y: string;
  amostras_2y: string;
  amostras_2a5y: string;
};

export function computeScore(
  infracoes2y: number,
  infracoes2a5y: number,
  amostras2y = 0,
  amostras2a5y = 0,
): { score: number; penalty: number } {
  const penalty =
    infracoes2y * 2 + infracoes2a5y * 1 + amostras2y * 1 + amostras2a5y * 0.5;
  const score = Math.max(0, Math.min(5, Math.round((5 - penalty) * 10) / 10));
  return { score, penalty };
}

const QQ_RESULTADO = `(
  f.resultado ILIKE '%amostra%'
  OR f.resultado ILIKE '%reprovad%'
  OR f.resultado ILIKE '%especifica%'
  OR f.resultado ILIKE '%etanol%'
  OR f.resultado ILIKE '%biodiesel%'
  OR f.resultado ILIKE '%enxofre%'
  OR f.resultado ILIKE '%qualidade%'
  OR f.resultado ILIKE '%comercializar/armazenar%'
  OR f.resultado ILIKE '%volume%'
  OR f.resultado ILIKE '%bomba%'
  OR f.resultado ILIKE '%quantidade%'
  OR f.resultado ILIKE '%litro%'
  OR f.resultado ILIKE '%medida%'
  OR f.resultado ILIKE '%aferi%'
)`;

const AMOSTRA_NC = `(
  f.resultado ILIKE '%amostra%reprovad%'
  OR f.resultado ILIKE '%amostra prova%reprovad%'
  OR f.resultado ~* 'amostra[[:space:]]+prova.*reprovad'
  OR f.resultado ILIKE '%fora das especifica%'
)`;

export async function computeScores(pool: Pool): Promise<number> {
  await pool.query(
    `
    INSERT INTO posto_scores (
      posto_id, score, penalty, formula_version,
      infracoes_2y, infracoes_2a5y, amostras_2y, amostras_2a5y, computed_at
    )
    SELECT p.id, 5.0, 0, $1, 0, 0, 0, 0, now()
    FROM postos p
    ON CONFLICT (posto_id) DO NOTHING
    `,
    [SCORE_FORMULA_VERSION],
  );

  const { rows } = await pool.query<AggRow>(
    `
    WITH docs AS (
      SELECT
        f.posto_id,
        f.numero_documento,
        MAX(f.data_df) AS data_df,
        bool_or(${AMOSTRA_NC}) AS eh_amostra_nc,
        bool_or(f.is_infracao AND ${QQ_RESULTADO}) AS eh_infracao_qq
      FROM fiscalizacoes f
      WHERE f.posto_id IS NOT NULL
        AND f.data_df >= (CURRENT_DATE - INTERVAL '5 years')
      GROUP BY f.posto_id, f.numero_documento
    ),
    classificados AS (
      SELECT
        posto_id,
        data_df,
        eh_amostra_nc,
        (eh_infracao_qq AND NOT eh_amostra_nc) AS eh_infracao
      FROM docs
      WHERE eh_amostra_nc OR eh_infracao_qq
    )
    SELECT
      posto_id::text AS posto_id,
      COUNT(*) FILTER (
        WHERE eh_infracao AND data_df >= (CURRENT_DATE - INTERVAL '2 years')
      )::text AS infracoes_2y,
      COUNT(*) FILTER (
        WHERE eh_infracao
          AND data_df < (CURRENT_DATE - INTERVAL '2 years')
          AND data_df >= (CURRENT_DATE - INTERVAL '5 years')
      )::text AS infracoes_2a5y,
      COUNT(*) FILTER (
        WHERE eh_amostra_nc AND data_df >= (CURRENT_DATE - INTERVAL '2 years')
      )::text AS amostras_2y,
      COUNT(*) FILTER (
        WHERE eh_amostra_nc
          AND data_df < (CURRENT_DATE - INTERVAL '2 years')
          AND data_df >= (CURRENT_DATE - INTERVAL '5 years')
      )::text AS amostras_2a5y
    FROM classificados
    GROUP BY posto_id
    `,
  );

  let updated = 0;
  for (const row of rows) {
    const i2 = Number(row.infracoes_2y);
    const i25 = Number(row.infracoes_2a5y);
    const a2 = Number(row.amostras_2y);
    const a25 = Number(row.amostras_2a5y);
    const { score, penalty } = computeScore(i2, i25, a2, a25);
    await pool.query(
      `
      INSERT INTO posto_scores (
        posto_id, score, penalty, formula_version,
        infracoes_2y, infracoes_2a5y, amostras_2y, amostras_2a5y, computed_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
      ON CONFLICT (posto_id) DO UPDATE SET
        score = EXCLUDED.score,
        penalty = EXCLUDED.penalty,
        formula_version = EXCLUDED.formula_version,
        infracoes_2y = EXCLUDED.infracoes_2y,
        infracoes_2a5y = EXCLUDED.infracoes_2a5y,
        amostras_2y = EXCLUDED.amostras_2y,
        amostras_2a5y = EXCLUDED.amostras_2a5y,
        computed_at = now()
      `,
      [row.posto_id, score, penalty, SCORE_FORMULA_VERSION, i2, i25, a2, a25],
    );
    updated += 1;
  }

  await pool.query(
    `
    UPDATE posto_scores s
    SET score = 5.0, penalty = 0,
        infracoes_2y = 0, infracoes_2a5y = 0,
        amostras_2y = 0, amostras_2a5y = 0,
        formula_version = $1, computed_at = now()
    WHERE NOT EXISTS (
      SELECT 1 FROM fiscalizacoes f
      WHERE f.posto_id = s.posto_id
        AND f.data_df >= (CURRENT_DATE - INTERVAL '5 years')
        AND (
          ${AMOSTRA_NC}
          OR (f.is_infracao AND ${QQ_RESULTADO})
        )
    )
    `,
    [SCORE_FORMULA_VERSION],
  );

  return updated;
}
