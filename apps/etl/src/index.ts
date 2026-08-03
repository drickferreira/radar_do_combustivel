import { Pool } from 'pg';
import { fetchCombustivelByUf, resolveUfs } from './anp.js';
import { migrate } from './migrate.js';
import { normalizeAnpItem } from './normalize.js';
import { upsertPostos } from './upsert.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  const scope = process.env.ETL_UF;
  const ufs = resolveUfs(scope);
  const delayMs = Number(process.env.ETL_DELAY_MS ?? 500);

  const pool = new Pool({ connectionString: databaseUrl });
  let upserted = 0;
  let skipped = 0;
  let runId: string | undefined;

  try {
    await migrate(pool);

    const run = await pool.query<{ id: string }>(
      `INSERT INTO etl_runs (source, scope, status)
       VALUES ('anp_revendedores_combustivel', $1, 'running')
       RETURNING id`,
      [ufs.join(',')],
    );
    runId = run.rows[0]?.id;

    for (const uf of ufs) {
      const rawItems = await fetchCombustivelByUf(uf, { delayMs });
      const normalized = [];
      for (const item of rawItems) {
        const posto = normalizeAnpItem(item);
        if (!posto) {
          skipped += 1;
          continue;
        }
        normalized.push(posto);
      }
      upserted += await upsertPostos(pool, normalized);
    }

    if (runId) {
      await pool.query(
        `UPDATE etl_runs
         SET status = 'success', finished_at = now(),
             records_upserted = $2, records_skipped = $3
         WHERE id = $1`,
        [runId, upserted, skipped],
      );
    }

    const { rows } = await pool.query<{ total: string; com_geo: string }>(`
      SELECT COUNT(*)::text AS total, COUNT(geom)::text AS com_geo FROM postos
    `);

    console.log(
      `[etl] done upserted=${upserted} skipped=${skipped} db_total=${rows[0]?.total} com_geo=${rows[0]?.com_geo}`,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (runId) {
      await pool.query(
        `UPDATE etl_runs
         SET status = 'error', finished_at = now(), error = $2,
             records_upserted = $3, records_skipped = $4
         WHERE id = $1`,
        [runId, message, upserted, skipped],
      );
    }
    throw err;
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[etl] failed', err);
  process.exit(1);
});
