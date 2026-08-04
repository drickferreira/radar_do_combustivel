import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { digitsOnly } from './normalize.js';

const PMQC_BASE =
  process.env.ANP_PMQC_BASE ??
  'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/pmqc';

const PMQC_LOCAL_DIR = process.env.PMQC_LOCAL_DIR ?? 'data/pmqc';

type Ensaio = { Resultado?: string; Unidade?: string; Conforme?: string };
type Amostra = {
  DataColeta?: string;
  GrupoProduto?: string;
  Produto?: string;
  Posto?: {
    razaosocial?: string;
    CNPJ?: string;
    Distribuidora?: string;
  };
  Ensaios?: Record<string, Ensaio>;
};

function monthPairs(count: number): Array<{ year: number; month: number }> {
  const out: Array<{ year: number; month: number }> = [];
  const now = new Date();
  let y = now.getUTCFullYear();
  let m = now.getUTCMonth() + 1; // 1-12
  for (let i = 0; i < count; i += 1) {
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
    out.push({ year: y, month: m });
  }
  return out;
}

async function fetchPmqcMonth(year: number, month: number): Promise<unknown | null> {
  const mm = String(month).padStart(2, '0');
  const localPath = path.join(PMQC_LOCAL_DIR, `pmqc_${year}_${mm}.json`);
  try {
    const raw = await fs.readFile(localPath, 'utf8');
    console.log(`[etl] PMQC using local ${localPath}`);
    return JSON.parse(raw);
  } catch {
    // fall through to network
  }

  const url = `${PMQC_BASE}/${year}/pmqc_${year}_${mm}.json`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json,text/plain,*/*',
      'User-Agent':
        'Mozilla/5.0 (compatible; RadarDoCombustivel/0.1; +https://github.com/drickferreira/radar_do_combustivel)',
      Referer:
        'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/pmqc-programa-de-monitoramento-da-qualidade-dos-combustiveis',
    },
  });
  if (res.status === 404 || res.status === 401 || res.status === 403) {
    console.warn(`[etl] PMQC ${year}-${mm} HTTP ${res.status}, skip`);
    return null;
  }
  if (!res.ok) throw new Error(`PMQC HTTP ${res.status} for ${url}`);
  return res.json();
}

async function upsertAmostra(
  client: PoolClient,
  opts: {
    codigo: string;
    cnpj: string;
    dataColeta: string | null;
    grupo: string | null;
    produto: string | null;
    uf: string | null;
    municipio: string | null;
    razao: string | null;
    bandeira: string | null;
    year: number;
    month: number;
    ensaios: Record<string, Ensaio>;
  },
): Promise<void> {
  const posto = await client.query<{ id: string }>(
    'SELECT id FROM postos WHERE cnpj = $1',
    [opts.cnpj],
  );
  const postoId = posto.rows[0]?.id ?? null;

  const { rows } = await client.query<{ id: string }>(
    `
    INSERT INTO pmqc_amostras (
      amostra_codigo, cnpj, posto_id, data_coleta, grupo_produto, produto,
      uf, municipio, razao_social, bandeira, source_year, source_month
    ) VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (amostra_codigo, source_year, source_month) DO UPDATE SET
      cnpj = EXCLUDED.cnpj,
      posto_id = EXCLUDED.posto_id,
      data_coleta = EXCLUDED.data_coleta,
      grupo_produto = EXCLUDED.grupo_produto,
      produto = EXCLUDED.produto,
      uf = EXCLUDED.uf,
      municipio = EXCLUDED.municipio,
      razao_social = EXCLUDED.razao_social,
      bandeira = EXCLUDED.bandeira
    RETURNING id
    `,
    [
      opts.codigo,
      opts.cnpj,
      postoId,
      opts.dataColeta,
      opts.grupo,
      opts.produto,
      opts.uf,
      opts.municipio,
      opts.razao,
      opts.bandeira,
      opts.year,
      opts.month,
    ],
  );

  const amostraId = rows[0]?.id;
  if (!amostraId) return;

  await client.query('DELETE FROM pmqc_ensaios WHERE amostra_id = $1', [amostraId]);
  for (const [ensaio, meta] of Object.entries(opts.ensaios)) {
    const conformeRaw = (meta.Conforme ?? '').trim().toLowerCase();
    const conforme =
      conformeRaw === 'sim' ? true : conformeRaw === 'não' || conformeRaw === 'nao' ? false : null;
    await client.query(
      `
      INSERT INTO pmqc_ensaios (amostra_id, ensaio, resultado, unidade, conforme)
      VALUES ($1,$2,$3,$4,$5)
      `,
      [amostraId, ensaio, meta.Resultado ?? null, meta.Unidade ?? null, conforme],
    );
  }
}

export async function ingestPmqc(pool: Pool, months = 6): Promise<number> {
  let upserted = 0;
  for (const { year, month } of monthPairs(months)) {
    console.log(`[etl] PMQC fetching ${year}-${String(month).padStart(2, '0')}`);
    const payload = await fetchPmqcMonth(year, month);
    if (!payload) {
      console.log(`[etl] PMQC ${year}-${month} not found, skip`);
      continue;
    }

    const root = (payload as { UF?: Record<string, unknown> }).UF ?? payload;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const [uf, ufNode] of Object.entries(root as Record<string, any>)) {
        const municipios = ufNode?.municipios ?? {};
        for (const [municipio, munNode] of Object.entries(municipios as Record<string, any>)) {
          const amostras = munNode?.amostras ?? {};
          for (const [codigo, raw] of Object.entries(amostras as Record<string, Amostra>)) {
            const cnpj = digitsOnly(raw.Posto?.CNPJ);
            if (cnpj.length !== 14) continue;
            await upsertAmostra(client, {
              codigo,
              cnpj,
              dataColeta: raw.DataColeta ?? null,
              grupo: raw.GrupoProduto ?? null,
              produto: raw.Produto ?? null,
              uf: uf.slice(0, 2).toUpperCase(),
              municipio,
              razao: raw.Posto?.razaosocial ?? null,
              bandeira: raw.Posto?.Distribuidora ?? null,
              year,
              month,
              ensaios: raw.Ensaios ?? {},
            });
            upserted += 1;
          }
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  return upserted;
}
