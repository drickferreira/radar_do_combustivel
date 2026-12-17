import fs from 'node:fs/promises';
import type { Pool, PoolClient } from 'pg';
import XLSX from 'xlsx';
import { digitsOnly } from './normalize.js';

const FISC_URL =
  process.env.ANP_FISC_URL ??
  'https://www.gov.br/anp/pt-br/centrais-de-conteudo/paineis-dinamicos-da-anp/arquivos-dados-brutos-do-painel-dinamico-da-fiscalizacao-do-abastecimento-da-sfi/dados-fisc-a-partir-2019.xlsx';

const FISC_LOCAL_PATH = process.env.FISC_LOCAL_PATH ?? 'data/fisc/dados-fisc-a-partir-2019.xlsx';

const INFRACAO_HINTS = [
  'auto de infração',
  'auto de infracao',
  'auto de interdição',
  'auto de interdicao',
  'auto de apreensão',
  'auto de apreensao',
  'termo de interdição',
  'termo de interdicao',
];

function excelSerialToIso(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return null;
    const mm = String(parsed.m).padStart(2, '0');
    const dd = String(parsed.d).padStart(2, '0');
    return `${parsed.y}-${mm}-${dd}`;
  }
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

function isInfracao(procedimento: string | null): boolean {
  const p = (procedimento ?? '').toLowerCase();
  return INFRACAO_HINTS.some((h) => p.includes(h));
}

type FiscRow = {
  cnpj: string;
  posto_id: string | null;
  data_df: string;
  numero_documento: string;
  segmento: string | null;
  procedimento: string;
  resultado: string;
  is_infracao: boolean;
};

/** Garante as dimensões em lote (insert distinct + select) e devolve nome -> id. */
async function ensureDims(
  client: PoolClient,
  table: 'fisc_segmentos' | 'fisc_procedimentos',
  nomes: string[],
): Promise<Map<string, number>> {
  const distinct = [...new Set(nomes)];
  if (distinct.length === 0) return new Map();
  await client.query(
    `INSERT INTO ${table} (nome)
     SELECT unnest($1::text[])
     ON CONFLICT (nome) DO NOTHING`,
    [distinct],
  );
  const { rows } = await client.query<{ id: string; nome: string }>(
    `SELECT id, nome FROM ${table} WHERE nome = ANY($1)`,
    [distinct],
  );
  return new Map(rows.map((r) => [r.nome, Number(r.id)]));
}

/**
 * Upsert em lote via jsonb_to_recordset: 1 query por chunk de 1.000,
 * em vez de 1 query por linha (+ selects de posto/dims). Na execução
 * ETL ANP #9 (2026-12-16), o modo registro a registro fez 44.200 de
 * 247.448 linhas em 2h e estourou o timeout do workflow.
 */
async function upsertChunk(
  client: PoolClient,
  chunk: FiscRow[],
  segmentoIds: Map<string, number>,
  procedimentoIds: Map<string, number>,
): Promise<void> {
  const payload = chunk.map((r) => ({
    cnpj: r.cnpj,
    posto_id: r.posto_id,
    data_df: r.data_df,
    numero_documento: r.numero_documento,
    segmento_id: r.segmento ? (segmentoIds.get(r.segmento) ?? null) : null,
    procedimento_id: procedimentoIds.get(r.procedimento),
    resultado: r.resultado,
    is_infracao: r.is_infracao,
  }));
  await client.query(
    `
    INSERT INTO fiscalizacoes (
      cnpj, posto_id, data_df, numero_documento, segmento_id, procedimento_id,
      resultado, is_infracao
    )
    SELECT
      r.cnpj, r.posto_id, r.data_df, r.numero_documento, r.segmento_id,
      r.procedimento_id, r.resultado, r.is_infracao
    FROM jsonb_to_recordset($1::jsonb) AS r(
      cnpj text, posto_id bigint, data_df date, numero_documento text,
      segmento_id smallint, procedimento_id smallint, resultado text,
      is_infracao boolean
    )
    ON CONFLICT (cnpj, numero_documento, procedimento_id, resultado, data_df) DO UPDATE SET
      posto_id = EXCLUDED.posto_id,
      segmento_id = EXCLUDED.segmento_id,
      is_infracao = EXCLUDED.is_infracao
    `,
    [JSON.stringify(payload)],
  );
}

export async function ingestFiscalizacao(pool: Pool): Promise<number> {
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(FISC_LOCAL_PATH);
    console.log(`[etl] fiscalização using local ${FISC_LOCAL_PATH}`);
  } catch {
    console.log(`[etl] fiscalização downloading ${FISC_URL}`);
    const res = await fetch(FISC_URL, {
      headers: {
        Accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream,*/*',
        'User-Agent':
          'Mozilla/5.0 (compatible; RadarDoCombustivel/0.1; +https://github.com/drickferreira/radar_do_combustivel)',
        Referer:
          'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/acoes-de-fiscalizacao',
      },
    });
    if (!res.ok) throw new Error(`Fiscalização HTTP ${res.status}`);
    buffer = Buffer.from(await res.arrayBuffer());
  }
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });

  // Mapa cnpj -> posto_id numa query só (mesmo padrão do SHPC).
  const { rows: postoRows } = await pool.query<{ id: string; cnpj: string }>(
    'SELECT id, cnpj FROM postos',
  );
  const postoByCnpj = new Map(postoRows.map((r) => [r.cnpj, r.id]));

  const parsed: FiscRow[] = [];
  for (const row of rows) {
    const cnpj = digitsOnly(String(row['CNPJ/CPF'] ?? ''));
    if (cnpj.length !== 14) continue;
    const procedimento = row['Procedimento de Fiscalização']
      ? String(row['Procedimento de Fiscalização'])
      : '';
    const segmento = row['Segmento Fiscalizado']
      ? String(row['Segmento Fiscalizado'])
      : null;
    parsed.push({
      cnpj,
      posto_id: postoByCnpj.get(cnpj) ?? null,
      data_df: excelSerialToIso(row['DATA DO DF']) ?? '1970-01-01',
      numero_documento:
        row['Número do Documento'] != null ? String(row['Número do Documento']) : '',
      segmento: segmento === '' ? null : segmento,
      procedimento,
      resultado: row['Resultado'] ? String(row['Resultado']) : '',
      is_infracao: isInfracao(procedimento || null),
    });
  }

  // ON CONFLICT não aceita a mesma chave duas vezes no mesmo comando.
  const deduped = [
    ...new Map(
      parsed.map((r) => [
        `${r.cnpj}|${r.numero_documento}|${r.procedimento}|${r.resultado}|${r.data_df}`,
        r,
      ]),
    ).values(),
  ];
  console.log(
    `[etl] fiscalização parsed=${parsed.length} deduped=${deduped.length} total_xlsx=${rows.length}`,
  );

  const client = await pool.connect();
  let segmentoIds: Map<string, number>;
  let procedimentoIds: Map<string, number>;
  try {
    segmentoIds = await ensureDims(
      client,
      'fisc_segmentos',
      deduped.flatMap((r) => (r.segmento ? [r.segmento] : [])),
    );
    procedimentoIds = await ensureDims(
      client,
      'fisc_procedimentos',
      deduped.map((r) => r.procedimento),
    );
  } finally {
    client.release();
  }

  let upserted = 0;
  const chunkSize = 1000;
  for (let i = 0; i < deduped.length; i += chunkSize) {
    const chunk = deduped.slice(i, i + chunkSize);
    const chunkClient = await pool.connect();
    try {
      await chunkClient.query('BEGIN');
      await upsertChunk(chunkClient, chunk, segmentoIds, procedimentoIds);
      await chunkClient.query('COMMIT');
      upserted += chunk.length;
    } catch (err) {
      await chunkClient.query('ROLLBACK');
      throw err;
    } finally {
      chunkClient.release();
    }
    if (upserted % 20000 < chunkSize || upserted === deduped.length) {
      console.log(`[etl] fiscalização progress ${upserted}/${deduped.length}`);
    }
  }
  return upserted;
}
