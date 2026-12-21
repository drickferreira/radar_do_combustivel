import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import type { Pool, PoolClient } from 'pg';
import { digitsOnly } from './normalize.js';

const SHPC_BASE =
  process.env.ANP_SHPC_BASE ??
  'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/dsas/ca';

const SHPC_LOCAL_DIR =
  process.env.SHPC_LOCAL_DIR ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/shpc');

const KNOWN_PRODUTOS = new Set([
  'GASOLINA',
  'GASOLINA ADITIVADA',
  'ETANOL',
  'DIESEL',
  'DIESEL S10',
  'GNV',
]);

type PriceRow = {
  cnpj: string;
  produto: string;
  dataColeta: string;
  valorVenda: number;
  valorCompra: number | null;
  unidade: string | null;
  bandeira: string | null;
  uf: string | null;
  municipio: string | null;
};

export function stripBom(s: string): string {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

export function parseBrNumber(raw: string): number | null {
  const t = raw.trim().replace(/\./g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function parseBrDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Semestres recentes: YYYY-01 (1º sem) / YYYY-02 (2º sem). */
export function recentSemesters(count: number, from = new Date()): string[] {
  let y = from.getUTCFullYear();
  let sem: 1 | 2 = from.getUTCMonth() < 6 ? 1 : 2;
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(`${y}-${String(sem).padStart(2, '0')}`);
    if (sem === 1) {
      sem = 2;
      y -= 1;
    } else {
      sem = 1;
    }
  }
  return out;
}

export function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ';' && !inQuotes) {
      cols.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  cols.push(cur);
  return cols;
}

export function mapShpcRow(
  cols: string[],
  headerIndex: Record<string, number>,
): PriceRow | null {
  const get = (name: string) => cols[headerIndex[name]]?.trim() ?? '';
  const cnpj = digitsOnly(get('CNPJ da Revenda'));
  if (cnpj.length !== 14) return null;
  const produto = get('Produto').toUpperCase();
  if (!KNOWN_PRODUTOS.has(produto)) return null;
  const dataColeta = parseBrDate(get('Data da Coleta'));
  const valorVenda = parseBrNumber(get('Valor de Venda'));
  if (!dataColeta || valorVenda == null) return null;
  const uf = get('Estado - Sigla').toUpperCase() || null;
  return {
    cnpj,
    produto,
    dataColeta,
    valorVenda,
    valorCompra: parseBrNumber(get('Valor de Compra')),
    unidade: get('Unidade de Medida') || null,
    bandeira: get('Bandeira') || null,
    uf: uf && uf.length === 2 ? uf : null,
    municipio: get('Municipio') || null,
  };
}

async function loadSemesterZip(semester: string): Promise<Uint8Array | null> {
  const localPath = path.join(SHPC_LOCAL_DIR, `ca-${semester}.zip`);
  try {
    const buf = await fs.readFile(localPath);
    console.log(`[etl] SHPC using local ${localPath}`);
    return new Uint8Array(buf);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`[etl] SHPC local miss ${localPath}: ${msg}`);
  }

  const url = `${SHPC_BASE}/ca-${semester}.zip`;
  console.log(`[etl] SHPC downloading ${url}`);
  const res = await fetch(url, {
    headers: {
      Accept: 'application/zip,application/octet-stream,*/*',
      'User-Agent':
        'Mozilla/5.0 (compatible; RadarDoCombustivel/0.1; +https://github.com/drickferreira/radar_do_combustivel)',
      Referer:
        'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/serie-historica-de-precos-de-combustiveis',
    },
  });
  if (res.status === 404 || res.status === 401 || res.status === 403) {
    console.warn(`[etl] SHPC ${semester} HTTP ${res.status}, skip`);
    return null;
  }
  if (!res.ok) throw new Error(`SHPC HTTP ${res.status} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

function extractCsv(zipBytes: Uint8Array): string {
  const files = unzipSync(zipBytes);
  const name = Object.keys(files).find((n) => n.toLowerCase().endsWith('.csv'));
  if (!name) throw new Error('SHPC zip sem CSV');
  return stripBom(new TextDecoder('utf-8').decode(files[name]));
}

async function loadCnpjMap(pool: Pool): Promise<Map<string, number>> {
  const { rows } = await pool.query<{ id: string; cnpj: string }>(
    'SELECT id, cnpj FROM postos',
  );
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.cnpj, Number(r.id));
  return map;
}

async function upsertChunk(
  client: PoolClient,
  semester: string,
  rows: PriceRow[],
  cnpjMap: Map<string, number>,
): Promise<number> {
  if (rows.length === 0) return 0;
  const cnpjs = rows.map((r) => r.cnpj);
  const postoIds = rows.map((r) => cnpjMap.get(r.cnpj) ?? null);
  const produtos = rows.map((r) => r.produto);
  const datas = rows.map((r) => r.dataColeta);
  const vendas = rows.map((r) => r.valorVenda);
  const compras = rows.map((r) => r.valorCompra);
  const unidades = rows.map((r) => r.unidade);
  const bandeiras = rows.map((r) => r.bandeira);
  const ufs = rows.map((r) => r.uf);
  const municipios = rows.map((r) => r.municipio);
  const semesters = rows.map(() => semester);

  await client.query(
    `
    INSERT INTO posto_precos (
      cnpj, posto_id, produto, data_coleta, valor_venda, valor_compra,
      unidade, bandeira, uf, municipio, source_semester
    )
    SELECT
      cnpj,
      posto_id,
      produto,
      data_coleta::date,
      valor_venda,
      valor_compra,
      unidade,
      bandeira,
      uf,
      municipio,
      source_semester
    FROM UNNEST(
      $1::text[],
      $2::bigint[],
      $3::text[],
      $4::text[],
      $5::numeric[],
      $6::numeric[],
      $7::text[],
      $8::text[],
      $9::text[],
      $10::text[],
      $11::text[]
    ) AS t(
      cnpj, posto_id, produto, data_coleta, valor_venda, valor_compra,
      unidade, bandeira, uf, municipio, source_semester
    )
    ON CONFLICT (cnpj, produto, data_coleta) DO UPDATE SET
      posto_id = COALESCE(EXCLUDED.posto_id, posto_precos.posto_id),
      valor_venda = EXCLUDED.valor_venda,
      valor_compra = EXCLUDED.valor_compra,
      unidade = EXCLUDED.unidade,
      bandeira = EXCLUDED.bandeira,
      uf = EXCLUDED.uf,
      municipio = EXCLUDED.municipio,
      source_semester = EXCLUDED.source_semester,
      ingested_at = now()
    `,
    [
      cnpjs,
      postoIds,
      produtos,
      datas,
      vendas,
      compras,
      unidades,
      bandeiras,
      ufs,
      municipios,
      semesters,
    ],
  );
  return rows.length;
}

export async function ingestShpc(pool: Pool, semesterCount = 1): Promise<number> {
  const ufFilter = (process.env.SHPC_UF ?? 'ALL').toUpperCase();
  const onlyUf = ufFilter === 'ALL' ? null : ufFilter;
  const candidates = recentSemesters(Math.max(semesterCount + 2, 3));
  const cnpjMap = await loadCnpjMap(pool);
  let loaded = 0;
  let upserted = 0;

  for (const semester of candidates) {
    if (loaded >= semesterCount) break;
    const zip = await loadSemesterZip(semester);
    if (!zip) continue;
    loaded += 1;

    const csv = extractCsv(zip);
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      console.warn(`[etl] SHPC ${semester} empty CSV`);
      continue;
    }

    const header = parseCsvLine(lines[0]).map((h) => h.trim());
    const headerIndex: Record<string, number> = {};
    header.forEach((h, i) => {
      headerIndex[h] = i;
    });
    for (const required of ['CNPJ da Revenda', 'Produto', 'Data da Coleta', 'Valor de Venda']) {
      if (headerIndex[required] == null) {
        throw new Error(`SHPC ${semester}: missing column ${required}`);
      }
    }

    const chunk: PriceRow[] = [];
    const chunkSize = 1000;
    let parsed = 0;
    let skipped = 0;

    const flush = async () => {
      if (chunk.length === 0) return;
      const deduped = new Map<string, PriceRow>();
      for (const row of chunk) {
        deduped.set(`${row.cnpj}|${row.produto}|${row.dataColeta}`, row);
      }
      const unique = [...deduped.values()];
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        upserted += await upsertChunk(client, semester, unique, cnpjMap);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
        chunk.length = 0;
      }
    };

    for (let i = 1; i < lines.length; i += 1) {
      const row = mapShpcRow(parseCsvLine(lines[i]), headerIndex);
      if (!row) {
        skipped += 1;
        continue;
      }
      if (onlyUf && row.uf !== onlyUf) continue;
      chunk.push(row);
      parsed += 1;
      if (chunk.length >= chunkSize) {
        await flush();
        if (parsed % 20000 === 0) {
          console.log(`[etl] SHPC ${semester} progress parsed=${parsed}`);
        }
      }
    }
    await flush();
    console.log(
      `[etl] SHPC ${semester} parsed=${parsed} skipped_malformed=${skipped} uf=${onlyUf ?? 'ALL'}`,
    );
  }

  if (loaded === 0) {
    throw new Error('SHPC: nenhum semestre disponível (tente data/shpc/ca-YYYY-SS.zip)');
  }

  // Sem histórico de preços: mantém só a coleta mais recente por posto/produto.
  const pruned = await pool.query(`
    DELETE FROM posto_precos pp
    USING (
      SELECT cnpj, produto, MAX(data_coleta) AS max_data
      FROM posto_precos
      GROUP BY cnpj, produto
    ) latest
    WHERE pp.cnpj = latest.cnpj
      AND pp.produto = latest.produto
      AND pp.data_coleta < latest.max_data
  `);
  console.log(`[etl] SHPC pruned old prices deleted=${pruned.rowCount ?? 0}`);

  return upserted;
}
