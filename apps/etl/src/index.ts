import { Pool } from 'pg';
import { fetchCombustivelByUf, resolveUfs } from './anp.js';
import { ingestFiscalizacao } from './fiscalizacao.js';
import { migrate } from './migrate.js';
import { normalizeAnpItem } from './normalize.js';
import { ingestPmqc } from './pmqc.js';
import { computeScores } from './score.js';
import { ingestShpc } from './shpc.js';
import { upsertPostos } from './upsert.js';

async function withRun(
  pool: Pool,
  source: string,
  scope: string,
  fn: () => Promise<{ upserted: number; skipped?: number }>,
): Promise<void> {
  const run = await pool.query<{ id: string }>(
    `INSERT INTO etl_runs (source, scope, status) VALUES ($1,$2,'running') RETURNING id`,
    [source, scope],
  );
  const runId = run.rows[0]?.id;
  try {
    const result = await fn();
    if (runId) {
      await pool.query(
        `UPDATE etl_runs SET status='success', finished_at=now(),
         records_upserted=$2, records_skipped=$3 WHERE id=$1`,
        [runId, result.upserted, result.skipped ?? 0],
      );
    }
    console.log(`[etl] ${source} done upserted=${result.upserted} skipped=${result.skipped ?? 0}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (runId) {
      await pool.query(
        `UPDATE etl_runs SET status='error', finished_at=now(), error=$2 WHERE id=$1`,
        [runId, message],
      );
    }
    throw err;
  }
}

async function runCadastro(pool: Pool): Promise<void> {
  const scope = process.env.ETL_UF;
  const ufs = resolveUfs(scope);
  const delayMs = Number(process.env.ETL_DELAY_MS ?? 500);
  await withRun(pool, 'anp_revendedores_combustivel', ufs.join(','), async () => {
    let upserted = 0;
    let skipped = 0;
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
    const { rows } = await pool.query<{ total: string; com_geo: string }>(
      `SELECT COUNT(*)::text AS total, COUNT(geom)::text AS com_geo FROM postos`,
    );
    console.log(`[etl] db_total=${rows[0]?.total} com_geo=${rows[0]?.com_geo}`);
    return { upserted, skipped };
  });
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

  const job = (process.env.ETL_JOB ?? 'cadastro').toLowerCase();
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await migrate(pool);

    if (job === 'cadastro') {
      await runCadastro(pool);
    } else if (job === 'pmqc') {
      const months = Number(process.env.PMQC_MONTHS ?? 6);
      await withRun(pool, 'anp_pmqc', `months=${months}`, async () => ({
        upserted: await ingestPmqc(pool, months),
      }));
    } else if (job === 'fiscalizacao') {
      await withRun(pool, 'anp_fiscalizacao', '2019+', async () => ({
        upserted: await ingestFiscalizacao(pool),
      }));
    } else if (job === 'score') {
      await withRun(pool, 'radar_score', 'anp-vc-open-v1', async () => ({
        upserted: await computeScores(pool),
      }));
    } else if (job === 'qualidade') {
      const months = Number(process.env.PMQC_MONTHS ?? 6);
      await withRun(pool, 'anp_pmqc', `months=${months}`, async () => ({
        upserted: await ingestPmqc(pool, months),
      }));
      await withRun(pool, 'anp_fiscalizacao', '2019+', async () => ({
        upserted: await ingestFiscalizacao(pool),
      }));
      await withRun(pool, 'radar_score', 'anp-vc-open-v1', async () => ({
        upserted: await computeScores(pool),
      }));
    } else if (job === 'precos' || job === 'shpc') {
      const semesters = Number(process.env.SHPC_SEMESTERS ?? 1);
      const uf = process.env.SHPC_UF ?? 'ALL';
      await withRun(pool, 'anp_shpc', `semesters=${semesters};uf=${uf}`, async () => ({
        upserted: await ingestShpc(pool, semesters),
      }));
    } else if (job === 'migrate') {
      console.log('[etl] migrations only');
    } else {
      throw new Error(
        `Unknown ETL_JOB=${job}. Use cadastro|pmqc|fiscalizacao|score|qualidade|precos|migrate`,
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[etl] failed', err);
  process.exit(1);
});
