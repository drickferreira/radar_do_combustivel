import fs from 'node:fs/promises';
import path from 'node:path';
import { unzipSync } from 'fflate';
import type { Pool, PoolClient } from 'pg';
import { digitsOnly } from './normalize.js';
import { parseCsvLine, stripBom } from './shpc.js';

/**
 * Fonte PMQC (ANP dados abertos). Desde a "abertura integral"
 * (out/2026) os arquivos mensais são zips em
 *   .../arquivos/pmqc/pmqc_YYYY_MM.zip
 * contendo .csv e .json planos: 1 linha por ensaio, amostra
 * identificada por IdNumeric, com conformes e não conformes.
 * O padrão antigo (.../pmqc/YYYY/pmqc_YYYY_MM.json aninhado
 * UF/municípios/amostras) retorna 404 — foi o que aconteceu na
 * execução ETL ANP #9 (2026-12-16, meses 2026-06..11).
 * Este parser aceita os dois formatos.
 */
const PMQC_BASE =
  process.env.ANP_PMQC_BASE ??
  'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/pmqc';

const PMQC_LOCAL_DIR = process.env.PMQC_LOCAL_DIR ?? 'data/pmqc';

export type PmqcEnsaio = {
  ensaio: string;
  resultado: string | null;
  unidade: string | null;
  conforme: boolean | null;
};

export type PmqcAmostra = {
  codigo: string;
  cnpj: string;
  dataColeta: string | null;
  grupo: string | null;
  produto: string | null;
  ensaios: PmqcEnsaio[];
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

function conformeBool(raw: unknown): boolean | null {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (s === 'sim' || s === 'true') return true;
  if (s === 'não' || s === 'nao' || s === 'false') return false;
  return null;
}

/** Normaliza nome de coluna: minúsculas, sem acento/espaço/underscore. */
function normKey(key: string): string {
  return key
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pick(row: Record<string, unknown>, candidates: string[]): unknown {
  const byNorm = new Map(Object.entries(row).map(([k, v]) => [normKey(k), v]));
  for (const c of candidates) {
    const v = byNorm.get(c);
    if (v != null && String(v).trim() !== '') return v;
  }
  return null;
}

function isoDate(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

/**
 * Formato novo (plano): 1 linha por ensaio. Agrupa por
 * IdNumeric (+ Produto, por segurança, como recomenda a ANP).
 * Replicatas do mesmo ensaio: mantém a não conforme, se houver,
 * para não esconder um "Não".
 */
export function groupFlatRows(rows: Array<Record<string, unknown>>): PmqcAmostra[] {
  const byCodigo = new Map<string, PmqcAmostra>();
  for (const row of rows) {
    const codigoRaw = pick(row, ['idnumeric', 'amostra', 'idamostra', 'codigoamostra', 'id']);
    const cnpj = digitsOnly(String(pick(row, ['cnpj', 'cnpjposto', 'cnpjrevenda']) ?? ''));
    if (codigoRaw == null || cnpj.length !== 14) continue;
    const produto = pick(row, ['produto']);
    const codigo = String(codigoRaw).trim();
    const key = `${codigo}|${produto ?? ''}`;
    let amostra = byCodigo.get(key);
    if (!amostra) {
      amostra = {
        codigo,
        cnpj,
        dataColeta: isoDate(pick(row, ['datacoleta', 'data', 'datadacoleta'])),
        grupo: (pick(row, ['grupoproduto', 'grupo']) as string | null) ?? null,
        produto: (produto as string | null) ?? null,
        ensaios: [],
      };
      byCodigo.set(key, amostra);
    }
    const ensaioNome = pick(row, ['ensaio', 'analise', 'parametro']);
    if (ensaioNome != null) {
      const ensaio: PmqcEnsaio = {
        ensaio: String(ensaioNome).trim(),
        resultado: (pick(row, ['resultado', 'valor']) as string | null) ?? null,
        unidade: (pick(row, ['unidade', 'unidademedida']) as string | null) ?? null,
        conforme: conformeBool(pick(row, ['conforme', 'conformidade'])),
      };
      const existing = amostra.ensaios.find((e) => e.ensaio === ensaio.ensaio);
      if (!existing) {
        amostra.ensaios.push(ensaio);
      } else if (existing.conforme !== false && ensaio.conforme === false) {
        Object.assign(existing, ensaio);
      }
    }
  }
  return [...byCodigo.values()];
}

/** Formato antigo (aninhado UF -> municípios -> amostras). */
export function flattenNested(payload: unknown): PmqcAmostra[] {
  const root = (payload as { UF?: Record<string, unknown> }).UF ?? payload;
  const out: PmqcAmostra[] = [];
  for (const [, ufNode] of Object.entries(root as Record<string, any>)) {
    const municipios = ufNode?.municipios ?? {};
    for (const [, munNode] of Object.entries(municipios as Record<string, any>)) {
      const amostras = munNode?.amostras ?? {};
      for (const [codigo, raw] of Object.entries(amostras as Record<string, any>)) {
        const cnpj = digitsOnly(raw.Posto?.CNPJ);
        if (cnpj.length !== 14) continue;
        out.push({
          codigo,
          cnpj,
          dataColeta: isoDate(raw.DataColeta),
          grupo: raw.GrupoProduto ?? null,
          produto: raw.Produto ?? null,
          ensaios: Object.entries(raw.Ensaios ?? {}).map(([ensaio, meta]: [string, any]) => ({
            ensaio,
            resultado: meta.Resultado ?? null,
            unidade: meta.Unidade ?? null,
            conforme: conformeBool(meta.Conforme),
          })),
        });
      }
    }
  }
  return out;
}

export function parsePmqcPayload(payload: unknown): PmqcAmostra[] {
  if (Array.isArray(payload)) {
    const rows = payload.filter(
      (r): r is Record<string, unknown> => r != null && typeof r === 'object',
    );
    const amostras = groupFlatRows(rows);
    if (rows.length > 0 && amostras.length === 0) {
      throw new Error(
        `PMQC: formato plano não reconhecido; colunas=${Object.keys(rows[0]).join(',')}`,
      );
    }
    return amostras;
  }
  return flattenNested(payload);
}

function parsePmqcCsv(csv: string): PmqcAmostra[] {
  const lines = stripBom(csv)
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const row: Record<string, unknown> = {};
    header.forEach((h, i) => {
      row[h] = cols[i]?.trim() ?? null;
    });
    return row;
  });
  const amostras = groupFlatRows(rows);
  if (rows.length > 0 && amostras.length === 0) {
    throw new Error(`PMQC: CSV não reconhecido; colunas=${header.join(',')}`);
  }
  return amostras;
}

async function fetchPmqcMonth(
  year: number,
  month: number,
): Promise<PmqcAmostra[] | null> {
  const mm = String(month).padStart(2, '0');

  // Arquivos locais (host): .zip novo ou .json antigo.
  for (const name of [`pmqc_${year}_${mm}.zip`, `PMQC_${year}_${mm}.zip`]) {
    try {
      const buf = await fs.readFile(path.join(PMQC_LOCAL_DIR, name));
      console.log(`[etl] PMQC using local ${name}`);
      return extractZip(new Uint8Array(buf));
    } catch {
      // tenta o próximo
    }
  }
  try {
    const raw = await fs.readFile(path.join(PMQC_LOCAL_DIR, `pmqc_${year}_${mm}.json`), 'utf8');
    console.log(`[etl] PMQC using local pmqc_${year}_${mm}.json`);
    return parsePmqcPayload(JSON.parse(raw));
  } catch {
    // fall through to network
  }

  const url = `${PMQC_BASE}/pmqc_${year}_${mm}.zip`;
  console.log(`[etl] PMQC downloading ${url}`);
  const res = await fetch(url, {
    headers: {
      Accept: 'application/zip,application/octet-stream,*/*',
      // gov.br recusa UA de bot (404/403); UA de navegador baixa normal,
      // confirmado em 2026-12-21 (curl com UA padrão e navegador).
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      Referer:
        'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/pmqc-programa-de-monitoramento-da-qualidade-dos-combustiveis',
    },
  });
  if (res.status === 404 || res.status === 401 || res.status === 403) {
    console.warn(`[etl] PMQC ${year}-${mm} HTTP ${res.status}, skip`);
    return null;
  }
  if (!res.ok) throw new Error(`PMQC HTTP ${res.status} for ${url}`);
  return extractZip(new Uint8Array(await res.arrayBuffer()));
}

function extractZip(zipBytes: Uint8Array): PmqcAmostra[] {
  const files = unzipSync(zipBytes);
  const names = Object.keys(files);
  const jsonName = names.find((n) => n.toLowerCase().endsWith('.json'));
  if (jsonName) {
    const text = stripBom(new TextDecoder('utf-8').decode(files[jsonName]));
    return parsePmqcPayload(JSON.parse(text));
  }
  const csvName = names.find((n) => n.toLowerCase().endsWith('.csv'));
  if (csvName) {
    return parsePmqcCsv(new TextDecoder('utf-8').decode(files[csvName]));
  }
  throw new Error(`PMQC zip sem .json/.csv (arquivos: ${names.join(', ')})`);
}

/**
 * Upsert em lote: amostras via jsonb_to_recordset (chunk de 500),
 * delete+insert de ensaios também em lote. Antes era ~1 query por
 * amostra + 1 por ensaio, com select de posto por amostra.
 */
async function upsertChunk(
  client: PoolClient,
  chunk: PmqcAmostra[],
  year: number,
  month: number,
  postoByCnpj: Map<string, string>,
): Promise<void> {
  const payload = chunk.map((a) => ({
    amostra_codigo: a.codigo,
    cnpj: a.cnpj,
    posto_id: postoByCnpj.get(a.cnpj) ?? null,
    data_coleta: a.dataColeta,
    grupo_produto: a.grupo,
    produto: a.produto,
    source_year: year,
    source_month: month,
  }));
  const { rows } = await client.query<{ id: string; amostra_codigo: string }>(
    `
    INSERT INTO pmqc_amostras (
      amostra_codigo, cnpj, posto_id, data_coleta, grupo_produto, produto,
      source_year, source_month
    )
    SELECT
      r.amostra_codigo, r.cnpj, r.posto_id, r.data_coleta, r.grupo_produto,
      r.produto, r.source_year, r.source_month
    FROM jsonb_to_recordset($1::jsonb) AS r(
      amostra_codigo text, cnpj text, posto_id bigint, data_coleta date,
      grupo_produto text, produto text, source_year int, source_month int
    )
    ON CONFLICT (amostra_codigo, source_year, source_month) DO UPDATE SET
      cnpj = EXCLUDED.cnpj,
      posto_id = EXCLUDED.posto_id,
      data_coleta = EXCLUDED.data_coleta,
      grupo_produto = EXCLUDED.grupo_produto,
      produto = EXCLUDED.produto
    RETURNING id, amostra_codigo
    `,
    [JSON.stringify(payload)],
  );

  const idByCodigo = new Map(rows.map((r) => [r.amostra_codigo, r.id]));
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return;
  await client.query('DELETE FROM pmqc_ensaios WHERE amostra_id = ANY($1)', [ids]);

  const ensaios = chunk.flatMap((a) => {
    const amostraId = idByCodigo.get(a.codigo);
    if (!amostraId) return [];
    return a.ensaios.map((e) => ({
      amostra_id: amostraId,
      ensaio: e.ensaio,
      resultado: e.resultado != null ? String(e.resultado) : null,
      unidade: e.unidade != null ? String(e.unidade) : null,
      conforme: e.conforme,
    }));
  });
  if (ensaios.length === 0) return;
  await client.query(
    `
    INSERT INTO pmqc_ensaios (amostra_id, ensaio, resultado, unidade, conforme)
    SELECT r.amostra_id, r.ensaio, r.resultado, r.unidade, r.conforme
    FROM jsonb_to_recordset($1::jsonb) AS r(
      amostra_id bigint, ensaio text, resultado text, unidade text, conforme boolean
    )
    ON CONFLICT (amostra_id, ensaio) DO UPDATE SET
      resultado = EXCLUDED.resultado,
      unidade = EXCLUDED.unidade,
      conforme = EXCLUDED.conforme
    `,
    [JSON.stringify(ensaios)],
  );
}

export async function ingestPmqc(pool: Pool, months = 6): Promise<number> {
  const { rows: postoRows } = await pool.query<{ id: string; cnpj: string }>(
    'SELECT id, cnpj FROM postos',
  );
  const postoByCnpj = new Map(postoRows.map((r) => [r.cnpj, r.id]));

  // A ANP publica com atraso (em 2026-12, o mês mais recente era
  // 2026-09): tenta alguns meses a mais até juntar `months` cargas.
  let loaded = 0;
  let upserted = 0;
  for (const { year, month } of monthPairs(months + 3)) {
    if (loaded >= months) break;
    console.log(`[etl] PMQC fetching ${year}-${String(month).padStart(2, '0')}`);
    const amostras = await fetchPmqcMonth(year, month);
    if (!amostras) {
      console.log(`[etl] PMQC ${year}-${month} not found, skip`);
      continue;
    }
    loaded += 1;

    // ON CONFLICT não aceita o mesmo codigo duas vezes no comando.
    const deduped = [...new Map(amostras.map((a) => [a.codigo, a])).values()];
    const chunkSize = 500;
    for (let i = 0; i < deduped.length; i += chunkSize) {
      const chunk = deduped.slice(i, i + chunkSize);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await upsertChunk(client, chunk, year, month, postoByCnpj);
        await client.query('COMMIT');
        upserted += chunk.length;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
    console.log(
      `[etl] PMQC ${year}-${String(month).padStart(2, '0')} amostras=${deduped.length}`,
    );
  }
  if (loaded === 0) {
    console.warn('[etl] PMQC: nenhum mês disponível na fonte');
  }

  // Retenção: mantém só a janela carregada (últimos `months` meses de
  // coleta); amostras mais antigas saem (ensaios vão junto via CASCADE).
  const pruned = await pool.query(
    `DELETE FROM pmqc_amostras
     WHERE data_coleta < (SELECT MAX(data_coleta) FROM pmqc_amostras)
       - ($1 || ' months')::interval`,
    [months],
  );
  console.log(`[etl] PMQC pruned old samples deleted=${pruned.rowCount ?? 0}`);

  return upserted;
}
