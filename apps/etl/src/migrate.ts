import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';

const MIGRATION_ID = '001_postos';

export async function migrate(pool: Pool): Promise<void> {
  const dir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../infra/sql',
  );
  const sqlPath = path.join(dir, '001_postos.sql');
  const sql = await fs.readFile(sqlPath, 'utf8');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const { rows } = await pool.query<{ id: string }>(
    'SELECT id FROM schema_migrations WHERE id = $1',
    [MIGRATION_ID],
  );
  if (rows.length > 0) {
    console.log(`[etl] migration ${MIGRATION_ID} already applied`);
    return;
  }

  await pool.query('BEGIN');
  try {
    await pool.query(sql);
    await pool.query('INSERT INTO schema_migrations (id) VALUES ($1)', [MIGRATION_ID]);
    await pool.query('COMMIT');
    console.log(`[etl] migration ${MIGRATION_ID} applied`);
  } catch (err) {
    await pool.query('ROLLBACK');
    throw err;
  }
}
