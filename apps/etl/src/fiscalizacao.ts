import fs from 'node:fs/promises';
import type { Pool } from 'pg';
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

  let upserted = 0;
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const row of chunk) {
        const cnpj = digitsOnly(String(row['CNPJ/CPF'] ?? ''));
        if (cnpj.length !== 14) continue;

        const procedimento = row['Procedimento de Fiscalização']
          ? String(row['Procedimento de Fiscalização'])
          : '';
        const resultado = row['Resultado'] ? String(row['Resultado']) : '';
        const dataDf = excelSerialToIso(row['DATA DO DF']);
        const numero =
          row['Número do Documento'] != null ? String(row['Número do Documento']) : '';
        const segmento = row['Segmento Fiscalizado'] ? String(row['Segmento Fiscalizado']) : null;

        // Foco em revenda; ainda assim guardamos outros segmentos se CNPJ casar com posto
        const posto = await client.query<{ id: string }>(
          'SELECT id FROM postos WHERE cnpj = $1',
          [cnpj],
        );
        const postoId = posto.rows[0]?.id ?? null;

        await client.query(
          `
          INSERT INTO fiscalizacoes (
            cnpj, posto_id, data_df, numero_documento, segmento, procedimento,
            resultado, uf, municipio, bairro, endereco, agente_economico, is_infracao
          ) VALUES (
            $1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13
          )
          ON CONFLICT (cnpj, numero_documento, procedimento, resultado, data_df) DO UPDATE SET
            posto_id = EXCLUDED.posto_id,
            segmento = EXCLUDED.segmento,
            uf = EXCLUDED.uf,
            municipio = EXCLUDED.municipio,
            bairro = EXCLUDED.bairro,
            endereco = EXCLUDED.endereco,
            agente_economico = EXCLUDED.agente_economico,
            is_infracao = EXCLUDED.is_infracao
          `,
          [
            cnpj,
            postoId,
            dataDf ?? '1970-01-01',
            numero,
            segmento,
            procedimento,
            resultado,
            row['UF'] ? String(row['UF']).slice(0, 2).toUpperCase() : null,
            row['Município'] ? String(row['Município']) : null,
            row['Bairro'] ? String(row['Bairro']) : null,
            row['ENDEREÇO'] ? String(row['ENDEREÇO']) : null,
            row['Agente Econômico'] ? String(row['Agente Econômico']) : null,
            isInfracao(procedimento || null),
          ],
        );
        upserted += 1;
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    if ((i / chunkSize) % 20 === 0) {
      console.log(`[etl] fiscalização progress ${Math.min(i + chunkSize, rows.length)}/${rows.length}`);
    }
  }
  return upserted;
}
