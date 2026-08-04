import type { FastifyInstance } from 'fastify';
import { clamp, isLatLngValid, parseIds, parseNumber } from '../http.js';
import {
  comparePostos,
  findNearby,
  getPostoById,
  listFiscalizacoes,
  listPmqc,
  listPrecosHistorico,
  searchPostos,
} from '../postos-repo.js';

const SHPC_DISCLAIMER =
  'Preços da Série Histórica de Preços de Combustíveis (SHPC/ANP). Amostragem LPC — não é cotação em tempo real de todos os postos.';

async function handleCompare(
  reply: {
    code: (n: number) => { send: (b: unknown) => unknown };
    header: (k: string, v: string) => void;
  },
  input: { ids?: unknown; produto?: unknown; lat?: unknown; lng?: unknown },
) {
  const ids = parseIds(input.ids);
  if (!ids || ids.length < 2 || ids.length > 3) {
    return reply.code(400).send({ error: 'Provide 2 or 3 posto ids', statusCode: 400 });
  }
  const produto = String(input.produto ?? 'GASOLINA').trim();
  if (!produto) {
    return reply.code(400).send({ error: 'produto is required', statusCode: 400 });
  }

  let lat: number | undefined;
  let lng: number | undefined;
  if (input.lat != null || input.lng != null) {
    if (input.lat == null || input.lng == null) {
      return reply.code(400).send({
        error: 'lat and lng must be provided together',
        statusCode: 400,
      });
    }
    lat = parseNumber(input.lat, 'lat');
    lng = parseNumber(input.lng, 'lng');
  }

  const items = await comparePostos({ ids, produto, lat, lng });
  if (items.length === 0) {
    return reply.code(404).send({ error: 'No postos found for given ids', statusCode: 404 });
  }

  reply.header('Cache-Control', 'public, max-age=30');
  return {
    produto: produto.toUpperCase(),
    count: items.length,
    disclaimer: SHPC_DISCLAIMER,
    items,
  };
}

export async function postosRoutes(app: FastifyInstance): Promise<void> {
  app.get('/postos/nearby', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    if (q.lat == null || q.lng == null) {
      return reply.code(400).send({ error: 'lat and lng are required', statusCode: 400 });
    }

    const lat = parseNumber(q.lat, 'lat');
    const lng = parseNumber(q.lng, 'lng');
    if (!isLatLngValid(lat, lng)) {
      return reply.code(400).send({ error: 'lat/lng out of range', statusCode: 400 });
    }

    const radiusMeters = clamp(Number(q.radiusMeters ?? 3000) || 3000, 100, 50_000);
    const limit = clamp(Number(q.limit ?? 50) || 50, 1, 200);

    const items = await findNearby({
      lat,
      lng,
      radiusMeters,
      limit,
      uf: q.uf,
      bandeira: q.bandeira,
      precoProduto: q.precoProduto,
    });

    reply.header('Cache-Control', 'public, max-age=30');
    return {
      query: {
        lat,
        lng,
        radiusMeters,
        limit,
        uf: q.uf ?? null,
        bandeira: q.bandeira ?? null,
        precoProduto: q.precoProduto ?? null,
      },
      count: items.length,
      items,
    };
  });

  app.get('/postos/compare', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    return handleCompare(reply, q);
  });

  app.post('/postos/compare', async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    return handleCompare(reply, body);
  });

  app.get('/postos/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!/^\d+$/.test(id)) {
      return reply.code(400).send({ error: 'id must be numeric', statusCode: 400 });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found', statusCode: 404 });
    }
    reply.header('Cache-Control', 'public, max-age=60');
    return posto;
  });

  app.get('/postos/:id/precos', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!/^\d+$/.test(id)) {
      return reply.code(400).send({ error: 'id must be numeric', statusCode: 400 });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found', statusCode: 404 });
    }
    const q = req.query as Record<string, string | undefined>;
    const items = await listPrecosHistorico(Number(id), {
      produto: q.produto,
      limit: Number(q.limit ?? 50) || 50,
    });
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      postoId: Number(id),
      count: items.length,
      disclaimer: SHPC_DISCLAIMER,
      items,
    };
  });

  app.get('/postos/:id/fiscalizacoes', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!/^\d+$/.test(id)) {
      return reply.code(400).send({ error: 'id must be numeric', statusCode: 400 });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found', statusCode: 404 });
    }
    const items = await listFiscalizacoes(Number(id));
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      postoId: Number(id),
      count: items.length,
      disclaimer:
        'Autuações podem não ser definitivas até o fim do processo sancionador (contraditório).',
      items,
    };
  });

  app.get('/postos/:id/pmqc', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!/^\d+$/.test(id)) {
      return reply.code(400).send({ error: 'id must be numeric', statusCode: 400 });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found', statusCode: 404 });
    }
    const items = await listPmqc(Number(id));
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      postoId: Number(id),
      count: items.length,
      disclaimer:
        'Dados abertos do PMQC são cadastro positivo (apenas amostras conformes publicadas pela ANP).',
      items,
    };
  });

  app.get('/postos', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const limit = clamp(Number(q.limit ?? 50) || 50, 1, 200);
    const offset = Math.max(0, Number(q.offset ?? 0) || 0);

    const hasFilter = Boolean(q.cnpj || q.uf || q.municipio || q.bandeira || q.q || q.produto);
    if (!hasFilter) {
      return reply.code(400).send({
        error: 'Provide at least one filter: cnpj, uf, municipio, bandeira, q, produto',
        statusCode: 400,
      });
    }

    const result = await searchPostos({
      cnpj: q.cnpj,
      uf: q.uf,
      municipio: q.municipio,
      bandeira: q.bandeira,
      q: q.q,
      produto: q.produto,
      limit,
      offset,
    });

    reply.header('Cache-Control', 'public, max-age=30');
    return {
      total: result.total,
      limit,
      offset,
      count: result.items.length,
      items: result.items,
    };
  });
}
