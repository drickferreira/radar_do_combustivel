import type { Pool, PoolClient } from 'pg';

/** Upsert de dimensão texto → id, com cache em memória por job. */
export async function ensureDimId(
  client: PoolClient,
  table: 'fisc_segmentos' | 'fisc_procedimentos',
  nome: string,
  cache: Map<string, number>,
): Promise<number> {
  const key = nome;
  const cached = cache.get(key);
  if (cached != null) return cached;

  const { rows } = await client.query<{ id: string }>(
    `
    INSERT INTO ${table} (nome) VALUES ($1)
    ON CONFLICT (nome) DO UPDATE SET nome = EXCLUDED.nome
    RETURNING id
    `,
    [nome],
  );
  const id = Number(rows[0]!.id);
  cache.set(key, id);
  return id;
}
