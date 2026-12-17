import type { Pool, PoolClient } from 'pg';
import type { PostoRecord } from '@radar/shared';

/**
 * Upsert em lote via jsonb_to_recordset: 3 queries por chunk
 * (postos, delete de produtos, insert de produtos), em vez de
 * ~6 queries sequenciais por posto. Contra o pooler do Supabase
 * a partir do GitHub Actions, o modo registro a registro levava
 * ~3s/posto (execução ETL ANP #5, 2026-12-16: 1.996 postos do RJ
 * não fecharam em 100 min), inviável para a carga do Brasil.
 */
async function upsertChunk(
  client: PoolClient,
  chunk: PostoRecord[],
): Promise<void> {
  const payload = chunk.map((p) => ({
    codigo_simp: p.codigoSimp,
    cnpj: p.cnpj,
    autorizacao: p.autorizacao,
    razao_social: p.razaoSocial,
    endereco: p.endereco,
    complemento: p.complemento,
    bairro: p.bairro,
    cep: p.cep,
    uf: p.uf,
    municipio: p.municipio,
    bandeira: p.bandeira,
    data_publicacao: p.dataPublicacao,
    data_vinculacao: p.dataVinculacao,
    latitude: p.latitude,
    longitude: p.longitude,
    validacao_geo: p.validacaoGeo,
    status_sigaf: p.statusSigaf,
    srid: p.srid,
    src: p.src,
  }));

  const { rows } = await client.query<{ id: string; cnpj: string }>(
    `
    INSERT INTO postos (
      codigo_simp, cnpj, autorizacao, razao_social,
      endereco, complemento, bairro, cep, uf, municipio, bandeira,
      data_publicacao, data_vinculacao,
      latitude, longitude, geom,
      validacao_geo, status_sigaf, srid, src,
      updated_at
    )
    SELECT
      r.codigo_simp, r.cnpj, r.autorizacao, r.razao_social,
      r.endereco, r.complemento, r.bairro, r.cep, r.uf, r.municipio, r.bandeira,
      r.data_publicacao, r.data_vinculacao,
      r.latitude, r.longitude,
      CASE
        WHEN r.latitude IS NOT NULL AND r.longitude IS NOT NULL
        THEN ST_SetSRID(ST_MakePoint(r.longitude, r.latitude), 4326)::geography
        ELSE NULL
      END,
      r.validacao_geo, r.status_sigaf, r.srid, r.src,
      now()
    FROM jsonb_to_recordset($1::jsonb) AS r(
      codigo_simp text, cnpj text, autorizacao text, razao_social text,
      endereco text, complemento text, bairro text, cep text, uf text,
      municipio text, bandeira text,
      data_publicacao date, data_vinculacao date,
      latitude float8, longitude float8,
      validacao_geo text, status_sigaf text, srid text, src text
    )
    ON CONFLICT (cnpj) DO UPDATE SET
      codigo_simp = EXCLUDED.codigo_simp,
      autorizacao = EXCLUDED.autorizacao,
      razao_social = EXCLUDED.razao_social,
      endereco = EXCLUDED.endereco,
      complemento = EXCLUDED.complemento,
      bairro = EXCLUDED.bairro,
      cep = EXCLUDED.cep,
      uf = EXCLUDED.uf,
      municipio = EXCLUDED.municipio,
      bandeira = EXCLUDED.bandeira,
      data_publicacao = EXCLUDED.data_publicacao,
      data_vinculacao = EXCLUDED.data_vinculacao,
      latitude = EXCLUDED.latitude,
      longitude = EXCLUDED.longitude,
      geom = EXCLUDED.geom,
      validacao_geo = EXCLUDED.validacao_geo,
      status_sigaf = EXCLUDED.status_sigaf,
      srid = EXCLUDED.srid,
      src = EXCLUDED.src,
      updated_at = now()
    RETURNING id, cnpj
    `,
    [JSON.stringify(payload)],
  );

  const idByCnpj = new Map(rows.map((r) => [r.cnpj, r.id]));
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return;

  await client.query('DELETE FROM posto_produtos WHERE posto_id = ANY($1)', [ids]);

  const produtos = chunk.flatMap((p) => {
    const postoId = idByCnpj.get(p.cnpj);
    if (!postoId) return [];
    return p.produtos.map((prod) => ({
      posto_id: postoId,
      produto: prod.produto,
      tancagem: prod.tancagem,
      unid_medida_tancagem: prod.unidMedidaTancagem,
      qtde_bicos: prod.qtdeBicos,
    }));
  });
  if (produtos.length === 0) return;

  await client.query(
    `
    INSERT INTO posto_produtos (posto_id, produto, tancagem, unid_medida_tancagem, qtde_bicos)
    SELECT r.posto_id, r.produto, r.tancagem, r.unid_medida_tancagem, r.qtde_bicos
    FROM jsonb_to_recordset($1::jsonb) AS r(
      posto_id bigint, produto text, tancagem float8,
      unid_medida_tancagem text, qtde_bicos int
    )
    ON CONFLICT (posto_id, produto) DO UPDATE SET
      tancagem = EXCLUDED.tancagem,
      unid_medida_tancagem = EXCLUDED.unid_medida_tancagem,
      qtde_bicos = EXCLUDED.qtde_bicos
    `,
    [JSON.stringify(produtos)],
  );
}

export async function upsertPostos(
  pool: Pool,
  postos: PostoRecord[],
  chunkSize = 500,
): Promise<number> {
  // ON CONFLICT não aceita o mesmo cnpj duas vezes no mesmo comando.
  const deduped = [...new Map(postos.map((p) => [p.cnpj, p])).values()];
  let count = 0;
  for (let i = 0; i < deduped.length; i += chunkSize) {
    const chunk = deduped.slice(i, i + chunkSize);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await upsertChunk(client, chunk);
      await client.query('COMMIT');
      count += chunk.length;
      console.log(`[etl] upsert postos ${count}/${deduped.length}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  return count;
}
