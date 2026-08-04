import type {
  FiscalizacaoDto,
  PmqcAmostraDto,
  PostoCompareItemDto,
  PostoDetailDto,
  PostoPrecoDto,
  PostoProdutoDto,
  PostoScoreDto,
  PostoSummaryDto,
} from '@radar/shared';
import { getPool } from './db.js';

type PostoRow = {
  id: string;
  codigo_simp: string | null;
  cnpj: string;
  autorizacao: string | null;
  razao_social: string;
  endereco: string | null;
  complemento: string | null;
  bairro: string | null;
  cep: string | null;
  uf: string;
  municipio: string;
  bandeira: string | null;
  data_publicacao: Date | string | null;
  data_vinculacao: Date | string | null;
  latitude: number | null;
  longitude: number | null;
  validacao_geo: string | null;
  status_sigaf: string | null;
  srid: string | null;
  src: string | null;
  distancia_metros?: number | string | null;
  score?: number | string | null;
  preco_produto?: string | null;
  preco_valor_venda?: number | string | null;
  preco_valor_compra?: number | string | null;
  preco_data_coleta?: Date | string | null;
  preco_unidade?: string | null;
};

type ProdutoRow = {
  produto: string;
  tancagem: string | number | null;
  unid_medida_tancagem: string | null;
  qtde_bicos: number | null;
};

function dateToIso(value: Date | string | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function toPrecoFromRow(row: PostoRow): PostoPrecoDto | null {
  if (row.preco_produto == null || row.preco_valor_venda == null || row.preco_data_coleta == null) {
    return null;
  }
  return {
    produto: row.preco_produto,
    valorVenda: Number(row.preco_valor_venda),
    valorCompra: row.preco_valor_compra == null ? null : Number(row.preco_valor_compra),
    dataColeta: dateToIso(row.preco_data_coleta)!,
    unidade: row.preco_unidade ?? null,
  };
}

function toSummary(row: PostoRow): PostoSummaryDto {
  const dto: PostoSummaryDto = {
    id: Number(row.id),
    codigoSimp: row.codigo_simp,
    cnpj: row.cnpj,
    razaoSocial: row.razao_social,
    endereco: row.endereco,
    bairro: row.bairro,
    cep: row.cep,
    uf: row.uf,
    municipio: row.municipio,
    bandeira: row.bandeira,
    latitude: row.latitude,
    longitude: row.longitude,
    statusSigaf: row.status_sigaf,
    score: row.score == null ? null : Number(row.score),
  };
  if (row.distancia_metros != null) {
    dto.distanciaMetros = Math.round(Number(row.distancia_metros) * 10) / 10;
  }
  const preco = toPrecoFromRow(row);
  if (preco) dto.preco = preco;
  return dto;
}

function toProduto(row: ProdutoRow): PostoProdutoDto {
  return {
    produto: row.produto,
    tancagem: row.tancagem == null ? null : Number(row.tancagem),
    unidMedidaTancagem: row.unid_medida_tancagem,
    qtdeBicos: row.qtde_bicos,
  };
}

const SUMMARY_COLS = `
  p.id, p.codigo_simp, p.cnpj, p.autorizacao, p.razao_social, p.endereco, p.complemento,
  p.bairro, p.cep, p.uf, p.municipio, p.bandeira, p.data_publicacao, p.data_vinculacao,
  p.latitude, p.longitude, p.validacao_geo, p.status_sigaf, p.srid, p.src,
  s.score
`;

export type NearbyParams = {
  lat: number;
  lng: number;
  radiusMeters: number;
  limit: number;
  uf?: string;
  bandeira?: string;
  precoProduto?: string;
};

export async function findNearby(params: NearbyParams): Promise<PostoSummaryDto[]> {
  const values: unknown[] = [params.lng, params.lat, params.radiusMeters, params.limit];
  let filters = '';
  if (params.uf) {
    values.push(params.uf.toUpperCase());
    filters += ` AND p.uf = $${values.length}`;
  }
  if (params.bandeira) {
    values.push(params.bandeira.toUpperCase());
    filters += ` AND UPPER(p.bandeira) = $${values.length}`;
  }

  let precoJoin = '';
  let precoSelect = '';
  if (params.precoProduto) {
    values.push(params.precoProduto.toUpperCase());
    const idx = values.length;
    precoJoin = `
    LEFT JOIN LATERAL (
      SELECT pp.produto, pp.valor_venda, pp.valor_compra, pp.data_coleta, pp.unidade
      FROM posto_precos pp
      WHERE pp.posto_id = p.id AND pp.produto = $${idx}::text
      ORDER BY pp.data_coleta DESC
      LIMIT 1
    ) preco ON true`;
    precoSelect = `
      , preco.produto AS preco_produto
      , preco.valor_venda AS preco_valor_venda
      , preco.valor_compra AS preco_valor_compra
      , preco.data_coleta AS preco_data_coleta
      , preco.unidade AS preco_unidade`;
  }

  const { rows } = await getPool().query<PostoRow>(
    `
    SELECT ${SUMMARY_COLS}
      ${precoSelect},
      ST_Distance(
        p.geom,
        ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography
      ) AS distancia_metros
    FROM postos p
    LEFT JOIN posto_scores s ON s.posto_id = p.id
    ${precoJoin}
    WHERE p.geom IS NOT NULL
      AND ST_DWithin(
        p.geom,
        ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography,
        $3::float8
      )
      ${filters}
    ORDER BY distancia_metros ASC
    LIMIT $4
    `,
    values,
  );
  return rows.map(toSummary);
}

export type SearchParams = {
  cnpj?: string;
  uf?: string;
  municipio?: string;
  bandeira?: string;
  q?: string;
  produto?: string;
  limit: number;
  offset: number;
};

export async function searchPostos(
  params: SearchParams,
): Promise<{ items: PostoSummaryDto[]; total: number }> {
  const where: string[] = [];
  const values: unknown[] = [];

  if (params.cnpj) {
    values.push(params.cnpj.replace(/\D/g, ''));
    where.push(`p.cnpj = $${values.length}`);
  }
  if (params.uf) {
    values.push(params.uf.toUpperCase());
    where.push(`p.uf = $${values.length}`);
  }
  if (params.municipio) {
    values.push(params.municipio.toUpperCase());
    where.push(`UPPER(p.municipio) = $${values.length}`);
  }
  if (params.bandeira) {
    values.push(params.bandeira.toUpperCase());
    where.push(`UPPER(p.bandeira) = $${values.length}`);
  }
  if (params.q) {
    values.push(`%${params.q.toUpperCase()}%`);
    where.push(`UPPER(p.razao_social) LIKE $${values.length}`);
  }
  if (params.produto) {
    values.push(params.produto.toUpperCase());
    where.push(`EXISTS (
      SELECT 1 FROM posto_produtos pp
      WHERE pp.posto_id = p.id AND UPPER(pp.produto) LIKE '%' || $${values.length} || '%'
    )`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countResult = await getPool().query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM postos p ${whereSql}`,
    values,
  );

  values.push(params.limit);
  const limitIdx = values.length;
  values.push(params.offset);
  const offsetIdx = values.length;

  const { rows } = await getPool().query<PostoRow>(
    `
    SELECT ${SUMMARY_COLS}
    FROM postos p
    LEFT JOIN posto_scores s ON s.posto_id = p.id
    ${whereSql}
    ORDER BY p.municipio, p.razao_social
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `,
    values,
  );

  return {
    items: rows.map(toSummary),
    total: Number(countResult.rows[0]?.total ?? 0),
  };
}

export async function getScore(postoId: number): Promise<PostoScoreDto | null> {
  const { rows } = await getPool().query<{
    score: string;
    penalty: string;
    formula_version: string;
    infracoes_2y: number;
    infracoes_2a5y: number;
    disclaimer: string;
    computed_at: Date;
  }>(
    `
    SELECT score, penalty, formula_version, infracoes_2y, infracoes_2a5y, disclaimer, computed_at
    FROM posto_scores WHERE posto_id = $1
    `,
    [postoId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    score: Number(row.score),
    penalty: Number(row.penalty),
    formulaVersion: row.formula_version,
    infracoes2y: Number(row.infracoes_2y),
    infracoes2a5y: Number(row.infracoes_2a5y),
    disclaimer: row.disclaimer,
    computedAt: row.computed_at.toISOString(),
  };
}

export async function getPostoById(id: number): Promise<PostoDetailDto | null> {
  const { rows } = await getPool().query<PostoRow>(
    `
    SELECT ${SUMMARY_COLS}
    FROM postos p
    LEFT JOIN posto_scores s ON s.posto_id = p.id
    WHERE p.id = $1
    `,
    [id],
  );
  const row = rows[0];
  if (!row) return null;

  const produtos = await getPool().query<ProdutoRow>(
    `
    SELECT produto, tancagem, unid_medida_tancagem, qtde_bicos
    FROM posto_produtos
    WHERE posto_id = $1
    ORDER BY produto
    `,
    [id],
  );

  return {
    ...toSummary(row),
    autorizacao: row.autorizacao,
    complemento: row.complemento,
    dataPublicacao: dateToIso(row.data_publicacao),
    dataVinculacao: dateToIso(row.data_vinculacao),
    validacaoGeo: row.validacao_geo,
    srid: row.srid,
    src: row.src,
    produtos: produtos.rows.map(toProduto),
    scoreDetail: await getScore(id),
    precos: await listLatestPrecos(id),
  };
}

export async function listLatestPrecos(postoId: number): Promise<PostoPrecoDto[]> {
  const { rows } = await getPool().query<{
    produto: string;
    valor_venda: string;
    valor_compra: string | null;
    data_coleta: Date;
    unidade: string | null;
  }>(
    `
    SELECT DISTINCT ON (produto)
      produto, valor_venda, valor_compra, data_coleta, unidade
    FROM posto_precos
    WHERE posto_id = $1
    ORDER BY produto, data_coleta DESC
    `,
    [postoId],
  );
  return rows.map((r) => ({
    produto: r.produto,
    valorVenda: Number(r.valor_venda),
    valorCompra: r.valor_compra == null ? null : Number(r.valor_compra),
    dataColeta: dateToIso(r.data_coleta)!,
    unidade: r.unidade,
  }));
}

export async function listPrecosHistorico(
  postoId: number,
  opts: { produto?: string; limit?: number } = {},
): Promise<PostoPrecoDto[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const values: unknown[] = [postoId];
  let filter = '';
  if (opts.produto) {
    values.push(opts.produto.toUpperCase());
    filter = ` AND produto = $${values.length}`;
  }
  values.push(limit);
  const { rows } = await getPool().query<{
    produto: string;
    valor_venda: string;
    valor_compra: string | null;
    data_coleta: Date;
    unidade: string | null;
  }>(
    `
    SELECT produto, valor_venda, valor_compra, data_coleta, unidade
    FROM posto_precos
    WHERE posto_id = $1 ${filter}
    ORDER BY data_coleta DESC, produto
    LIMIT $${values.length}
    `,
    values,
  );
  return rows.map((r) => ({
    produto: r.produto,
    valorVenda: Number(r.valor_venda),
    valorCompra: r.valor_compra == null ? null : Number(r.valor_compra),
    dataColeta: dateToIso(r.data_coleta)!,
    unidade: r.unidade,
  }));
}

export async function comparePostos(opts: {
  ids: number[];
  produto: string;
  lat?: number;
  lng?: number;
}): Promise<PostoCompareItemDto[]> {
  const produto = opts.produto.toUpperCase();
  const values: unknown[] = [opts.ids, produto];
  let distanceSelect = ', NULL::float8 AS distancia_metros';
  if (opts.lat != null && opts.lng != null) {
    values.push(opts.lng, opts.lat);
    distanceSelect = `,
      CASE WHEN p.geom IS NULL THEN NULL
      ELSE ST_Distance(
        p.geom,
        ST_SetSRID(ST_MakePoint($3::float8, $4::float8), 4326)::geography
      ) END AS distancia_metros`;
  }

  const { rows } = await getPool().query<PostoRow>(
    `
    SELECT ${SUMMARY_COLS}
      , preco.produto AS preco_produto
      , preco.valor_venda AS preco_valor_venda
      , preco.valor_compra AS preco_valor_compra
      , preco.data_coleta AS preco_data_coleta
      , preco.unidade AS preco_unidade
      ${distanceSelect}
    FROM postos p
    LEFT JOIN posto_scores s ON s.posto_id = p.id
    LEFT JOIN LATERAL (
      SELECT pp.produto, pp.valor_venda, pp.valor_compra, pp.data_coleta, pp.unidade
      FROM posto_precos pp
      WHERE pp.posto_id = p.id AND pp.produto = $2::text
      ORDER BY pp.data_coleta DESC
      LIMIT 1
    ) preco ON true
    WHERE p.id = ANY($1::bigint[])
    ORDER BY array_position($1::bigint[], p.id)
    `,
    values,
  );

  return rows.map((row) => {
    const summary = toSummary(row);
    return {
      ...summary,
      preco: toPrecoFromRow(row),
    };
  });
}

export async function listFiscalizacoes(postoId: number, limit = 50): Promise<FiscalizacaoDto[]> {
  const { rows } = await getPool().query<{
    id: string;
    data_df: Date | null;
    numero_documento: string | null;
    segmento: string | null;
    procedimento: string | null;
    resultado: string | null;
    is_infracao: boolean;
  }>(
    `
    SELECT id, data_df, numero_documento, segmento, procedimento, resultado, is_infracao
    FROM fiscalizacoes
    WHERE posto_id = $1
    ORDER BY data_df DESC NULLS LAST
    LIMIT $2
    `,
    [postoId, limit],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    dataDf: dateToIso(r.data_df),
    numeroDocumento: r.numero_documento,
    segmento: r.segmento,
    procedimento: r.procedimento,
    resultado: r.resultado,
    isInfracao: r.is_infracao,
  }));
}

export async function listPmqc(postoId: number, limit = 20): Promise<PmqcAmostraDto[]> {
  const { rows } = await getPool().query<{
    id: string;
    amostra_codigo: string;
    data_coleta: Date | null;
    grupo_produto: string | null;
    produto: string | null;
  }>(
    `
    SELECT id, amostra_codigo, data_coleta, grupo_produto, produto
    FROM pmqc_amostras
    WHERE posto_id = $1
    ORDER BY data_coleta DESC NULLS LAST
    LIMIT $2
    `,
    [postoId, limit],
  );

  const out: PmqcAmostraDto[] = [];
  for (const amostra of rows) {
    const ensaios = await getPool().query<{
      ensaio: string;
      resultado: string | null;
      unidade: string | null;
      conforme: boolean | null;
    }>(
      `SELECT ensaio, resultado, unidade, conforme FROM pmqc_ensaios WHERE amostra_id = $1 ORDER BY ensaio`,
      [amostra.id],
    );
    const conformeVals = ensaios.rows.map((e) => e.conforme).filter((v) => v != null);
    const conformeGeral =
      conformeVals.length === 0 ? null : conformeVals.every((v) => v === true);
    out.push({
      id: Number(amostra.id),
      amostraCodigo: amostra.amostra_codigo,
      dataColeta: dateToIso(amostra.data_coleta),
      grupoProduto: amostra.grupo_produto,
      produto: amostra.produto,
      conformeGeral,
      ensaios: ensaios.rows.map((e) => ({
        ensaio: e.ensaio,
        resultado: e.resultado,
        unidade: e.unidade,
        conforme: e.conforme,
      })),
    });
  }
  return out;
}
