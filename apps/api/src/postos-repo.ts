import type {
  PostoDetailDto,
  PostoProdutoDto,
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
  };
  if (row.distancia_metros != null) {
    dto.distanciaMetros = Math.round(Number(row.distancia_metros) * 10) / 10;
  }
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
  id, codigo_simp, cnpj, autorizacao, razao_social, endereco, complemento,
  bairro, cep, uf, municipio, bandeira, data_publicacao, data_vinculacao,
  latitude, longitude, validacao_geo, status_sigaf, srid, src
`;

export type NearbyParams = {
  lat: number;
  lng: number;
  radiusMeters: number;
  limit: number;
  uf?: string;
  bandeira?: string;
};

export async function findNearby(params: NearbyParams): Promise<PostoSummaryDto[]> {
  const values: unknown[] = [
    params.lng,
    params.lat,
    params.radiusMeters,
    params.limit,
  ];
  let filters = '';
  if (params.uf) {
    values.push(params.uf.toUpperCase());
    filters += ` AND uf = $${values.length}`;
  }
  if (params.bandeira) {
    values.push(params.bandeira.toUpperCase());
    filters += ` AND UPPER(bandeira) = $${values.length}`;
  }

  const { rows } = await getPool().query<PostoRow>(
    `
    SELECT ${SUMMARY_COLS},
      ST_Distance(
        geom,
        ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography
      ) AS distancia_metros
    FROM postos
    WHERE geom IS NOT NULL
      AND ST_DWithin(
        geom,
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
    where.push(`cnpj = $${values.length}`);
  }
  if (params.uf) {
    values.push(params.uf.toUpperCase());
    where.push(`uf = $${values.length}`);
  }
  if (params.municipio) {
    values.push(params.municipio.toUpperCase());
    where.push(`UPPER(municipio) = $${values.length}`);
  }
  if (params.bandeira) {
    values.push(params.bandeira.toUpperCase());
    where.push(`UPPER(bandeira) = $${values.length}`);
  }
  if (params.q) {
    values.push(`%${params.q.toUpperCase()}%`);
    where.push(`UPPER(razao_social) LIKE $${values.length}`);
  }
  if (params.produto) {
    values.push(params.produto.toUpperCase());
    where.push(`EXISTS (
      SELECT 1 FROM posto_produtos pp
      WHERE pp.posto_id = postos.id AND UPPER(pp.produto) LIKE '%' || $${values.length} || '%'
    )`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await getPool().query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM postos ${whereSql}`,
    values,
  );

  values.push(params.limit);
  const limitIdx = values.length;
  values.push(params.offset);
  const offsetIdx = values.length;

  const { rows } = await getPool().query<PostoRow>(
    `
    SELECT ${SUMMARY_COLS}
    FROM postos
    ${whereSql}
    ORDER BY municipio, razao_social
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `,
    values,
  );

  return {
    items: rows.map(toSummary),
    total: Number(countResult.rows[0]?.total ?? 0),
  };
}

export async function getPostoById(id: number): Promise<PostoDetailDto | null> {
  const { rows } = await getPool().query<PostoRow>(
    `SELECT ${SUMMARY_COLS} FROM postos WHERE id = $1`,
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

  const summary = toSummary(row);
  return {
    ...summary,
    autorizacao: row.autorizacao,
    complemento: row.complemento,
    dataPublicacao: dateToIso(row.data_publicacao),
    dataVinculacao: dateToIso(row.data_vinculacao),
    validacaoGeo: row.validacao_geo,
    srid: row.srid,
    src: row.src,
    produtos: produtos.rows.map(toProduto),
  };
}
