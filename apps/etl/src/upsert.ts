import type { Pool, PoolClient } from 'pg';
import type { PostoRecord } from '@radar/shared';

async function upsertOne(client: PoolClient, posto: PostoRecord): Promise<void> {
  const { rows } = await client.query<{ id: string }>(
    `
    INSERT INTO postos (
      codigo_simp, cnpj, autorizacao, razao_social,
      endereco, complemento, bairro, cep, uf, municipio, bandeira,
      data_publicacao, data_vinculacao,
      latitude, longitude, geom,
      validacao_geo, status_sigaf, srid, src,
      updated_at
    ) VALUES (
      $1, $2, $3, $4,
      $5, $6, $7, $8, $9, $10, $11,
      $12::date, $13::date,
      $14::float8, $15::float8,
      CASE
        WHEN $14::float8 IS NOT NULL AND $15::float8 IS NOT NULL
        THEN ST_SetSRID(ST_MakePoint($15::float8, $14::float8), 4326)::geography
        ELSE NULL
      END,
      $16, $17, $18, $19,
      now()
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
    RETURNING id
    `,
    [
      posto.codigoSimp,
      posto.cnpj,
      posto.autorizacao,
      posto.razaoSocial,
      posto.endereco,
      posto.complemento,
      posto.bairro,
      posto.cep,
      posto.uf,
      posto.municipio,
      posto.bandeira,
      posto.dataPublicacao,
      posto.dataVinculacao,
      posto.latitude,
      posto.longitude,
      posto.validacaoGeo,
      posto.statusSigaf,
      posto.srid,
      posto.src,
    ],
  );

  const postoId = rows[0]?.id;
  if (!postoId) return;

  await client.query('DELETE FROM posto_produtos WHERE posto_id = $1', [postoId]);

  for (const p of posto.produtos) {
    await client.query(
      `
      INSERT INTO posto_produtos (posto_id, produto, tancagem, unid_medida_tancagem, qtde_bicos)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (posto_id, produto) DO UPDATE SET
        tancagem = EXCLUDED.tancagem,
        unid_medida_tancagem = EXCLUDED.unid_medida_tancagem,
        qtde_bicos = EXCLUDED.qtde_bicos
      `,
      [postoId, p.produto, p.tancagem, p.unidMedidaTancagem, p.qtdeBicos],
    );
  }
}

export async function upsertPostos(
  pool: Pool,
  postos: PostoRecord[],
  chunkSize = 100,
): Promise<number> {
  let count = 0;
  for (let i = 0; i < postos.length; i += chunkSize) {
    const chunk = postos.slice(i, i + chunkSize);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const posto of chunk) {
        await upsertOne(client, posto);
        count += 1;
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  return count;
}
