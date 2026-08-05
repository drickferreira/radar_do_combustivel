import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { createApp } from './app.js';
import { closePool } from './db.js';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://radar:radar@127.0.0.1:5433/radar';

async function dbReachable(): Promise<boolean> {
  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 2000 });
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await pool.end();
  }
}

const hasDb = await dbReachable();

describe('api integration (postgres)', { skip: !hasDb }, () => {
  let app: FastifyInstance;
  let pool: Pool;
  let idA = 0;
  let idB = 0;

  before(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.NODE_ENV = 'test';
    process.env.RATE_LIMIT_MAX = '1000';
    pool = new Pool({ connectionString: databaseUrl });

    await pool.query(`
      INSERT INTO postos (
        cnpj, razao_social, uf, municipio, bandeira, latitude, longitude, geom
      ) VALUES
        (
          '99999999000191',
          'RADAR TEST POSTO A',
          'DF',
          'BRASILIA',
          'TESTE',
          -15.7942,
          -47.8825,
          ST_SetSRID(ST_MakePoint(-47.8825, -15.7942), 4326)::geography
        ),
        (
          '99999999000272',
          'RADAR TEST POSTO B',
          'DF',
          'BRASILIA',
          'TESTE',
          -15.795,
          -47.883,
          ST_SetSRID(ST_MakePoint(-47.883, -15.795), 4326)::geography
        )
      ON CONFLICT (cnpj) DO UPDATE SET
        razao_social = EXCLUDED.razao_social,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        geom = EXCLUDED.geom
      RETURNING id, cnpj
    `);

    const rows = await pool.query<{ id: string; cnpj: string }>(
      `SELECT id, cnpj FROM postos WHERE cnpj IN ('99999999000191','99999999000272') ORDER BY cnpj`,
    );
    idA = Number(rows.rows[0]!.id);
    idB = Number(rows.rows[1]!.id);

    await pool.query(`DELETE FROM posto_produtos WHERE posto_id IN ($1,$2)`, [idA, idB]);
    await pool.query(
      `INSERT INTO posto_produtos (posto_id, produto, tancagem, unid_medida_tancagem, qtde_bicos)
       VALUES ($1,'GASOLINA',10000,'m3',4) ON CONFLICT DO NOTHING`,
      [idA],
    );

    await pool.query(
      `
      INSERT INTO posto_scores (
        posto_id, score, penalty, formula_version,
        infracoes_2y, infracoes_2a5y, amostras_2y, amostras_2a5y
      ) VALUES
        ($1, 3.0, 2, 'test', 1, 0, 0, 0),
        ($2, 5.0, 0, 'test', 0, 0, 0, 0)
      ON CONFLICT (posto_id) DO UPDATE SET score = EXCLUDED.score, penalty = EXCLUDED.penalty
      `,
      [idA, idB],
    );

    await pool.query(`DELETE FROM posto_precos WHERE cnpj IN ('99999999000191','99999999000272')`);
    await pool.query(
      `
      INSERT INTO posto_precos (
        cnpj, posto_id, produto, data_coleta, valor_venda, unidade, source_semester
      ) VALUES
        ('99999999000191', $1, 'GASOLINA', '2026-05-01', 6.11, 'R$ / litro', '2026-01'),
        ('99999999000272', $2, 'GASOLINA', '2026-05-01', 6.22, 'R$ / litro', '2026-01')
      `,
      [idA, idB],
    );

    app = await createApp({ logger: false });
  });

  after(async () => {
    await app.close();
    await closePool();
    await pool.query(`DELETE FROM posto_precos WHERE cnpj IN ('99999999000191','99999999000272')`);
    await pool.query(`DELETE FROM posto_scores WHERE posto_id IN ($1,$2)`, [idA, idB]);
    await pool.query(`DELETE FROM posto_produtos WHERE posto_id IN ($1,$2)`, [idA, idB]);
    await pool.query(`DELETE FROM postos WHERE cnpj IN ('99999999000191','99999999000272')`);
    await pool.end();
  });

  it('nearby returns seeded postos with optional price', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/postos/nearby?lat=-15.7942&lng=-47.8825&radiusMeters=2000&limit=10&precoProduto=GASOLINA',
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { items: Array<{ id: number; preco?: { valorVenda: number } }> };
    const found = body.items.filter((i) => i.id === idA || i.id === idB);
    assert.ok(found.length >= 1);
    assert.ok(found.some((i) => i.preco?.valorVenda != null));
  });

  it('detail includes score, precos and qualidadeResumo', async () => {
    const res = await app.inject({ method: 'GET', url: `/postos/${idA}` });
    assert.equal(res.statusCode, 200);
    const body = res.json() as {
      id: number;
      score: number;
      precos: Array<{ produto: string }>;
      produtos: unknown[];
      qualidadeResumo: {
        janelaAnos: number;
        fiscalizacoes: number;
        amostrasColetadas: number;
      };
    };
    assert.equal(body.id, idA);
    assert.equal(body.score, 3);
    assert.ok(body.precos.some((p) => p.produto === 'GASOLINA'));
    assert.ok(body.produtos.length >= 1);
    assert.equal(body.qualidadeResumo.janelaAnos, 5);
  });

  it('compare returns both with prices', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/postos/compare?ids=${idA},${idB}&produto=GASOLINA&lat=-15.7942&lng=-47.8825`,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as {
      count: number;
      items: Array<{ id: number; preco: { valorVenda: number } | null }>;
    };
    assert.equal(body.count, 2);
    assert.ok(body.items.every((i) => i.preco && i.preco.valorVenda > 0));
  });

  it('search by uf and ready endpoints', async () => {
    const search = await app.inject({ method: 'GET', url: '/postos?uf=DF&q=RADAR%20TEST&limit=5' });
    assert.equal(search.statusCode, 200);
    const body = search.json() as { items: Array<{ razaoSocial: string }> };
    assert.ok(body.items.some((i) => i.razaoSocial.includes('RADAR TEST')));

    const ready = await app.inject({ method: 'GET', url: '/ready' });
    assert.equal(ready.statusCode, 200);
  });

  it('precos history endpoint', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/postos/${idA}/precos?produto=GASOLINA`,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { count: number; items: unknown[] };
    assert.ok(body.count >= 1);
  });
});
