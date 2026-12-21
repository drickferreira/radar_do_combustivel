import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';

const MIGRATIONS = [
  '001_postos.sql',
  '002_qualidade.sql',
  '003_precos.sql',
  '004_score_amostras.sql',
  '005_contato.sql',
] as const;

export async function migrate(pool: Pool): Promise<void> {
  const dir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../infra/sql',
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  for (const file of MIGRATIONS) {
    const id = file.replace(/\.sql$/, '');
    const { rows } = await pool.query<{ id: string }>(
      'SELECT id FROM schema_migrations WHERE id = $1',
      [id],
    );
    if (rows.length > 0) {
      console.log(`[etl] migration ${id} already applied`);
      continue;
    }

    const sql = await fs.readFile(path.join(dir, file), 'utf8');
    await pool.query('BEGIN');
    try {
      await pool.query(sql);
      await pool.query('INSERT INTO schema_migrations (id) VALUES ($1)', [id]);
      await pool.query('COMMIT');
      console.log(`[etl] migration ${id} applied`);
    } catch (err) {
      await pool.query('ROLLBACK');
      throw err;
    }
  }
}
