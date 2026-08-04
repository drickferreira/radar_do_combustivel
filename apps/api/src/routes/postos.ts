import type { FastifyInstance } from 'fastify';
import {
  comparePostos,
  findNearby,
  getPostoById,
  listFiscalizacoes,
  listPmqc,
  listPrecosHistorico,
  searchPostos,
} from '../postos-repo.js';

function parseNumber(value: unknown, name: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw Object.assign(new Error(`Invalid ${name}`), { statusCode: 400 });
  }
  return n;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimit(ip: string, limit = 120, windowMs = 60_000): boolean {
  const now = Date.now();
  const current = hits.get(ip);
  if (!current || current.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

const SHPC_DISCLAIMER =
  'Preços da Série Histórica de Preços de Combustíveis (SHPC/ANP). Amostragem LPC — não é cotação em tempo real de todos os postos.';

function parseIds(raw: unknown): number[] | null {
  if (Array.isArray(raw)) {
    const ids = raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
    return ids.length ? [...new Set(ids)] : null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ids = raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    return ids.length ? [...new Set(ids)] : null;
  }
  return null;
}

async function handleCompare(
  reply: {
    code: (n: number) => { send: (b: unknown) => unknown };
    header: (k: string, v: string) => void;
  },
  input: { ids?: unknown; produto?: unknown; lat?: unknown; lng?: unknown },
) {
  const ids = parseIds(input.ids);
  if (!ids || ids.length < 2 || ids.length > 3) {
    return reply.code(400).send({ error: 'Provide 2 or 3 posto ids' });
  }
  const produto = String(input.produto ?? 'GASOLINA').trim();
  if (!produto) {
    return reply.code(400).send({ error: 'produto is required' });
  }

  let lat: number | undefined;
  let lng: number | undefined;
  if (input.lat != null || input.lng != null) {
    if (input.lat == null || input.lng == null) {
      return reply.code(400).send({ error: 'lat and lng must be provided together' });
    }
    lat = parseNumber(input.lat, 'lat');
    lng = parseNumber(input.lng, 'lng');
  }

  const items = await comparePostos({ ids, produto, lat, lng });
  if (items.length === 0) {
    return reply.code(404).send({ error: 'No postos found for given ids' });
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
  app.addHook('onRequest', async (req, reply) => {
    const ip = req.ip || 'unknown';
    if (!rateLimit(ip)) {
      return reply.code(429).send({ error: 'Too Many Requests' });
    }
  });

  app.get('/postos/nearby', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    if (q.lat == null || q.lng == null) {
      return reply.code(400).send({ error: 'lat and lng are required' });
    }

    const lat = parseNumber(q.lat, 'lat');
    const lng = parseNumber(q.lng, 'lng');
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return reply.code(400).send({ error: 'lat/lng out of range' });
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
      return reply.code(400).send({ error: 'id must be numeric' });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found' });
    }
    reply.header('Cache-Control', 'public, max-age=60');
    return posto;
  });

  app.get('/postos/:id/precos', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!/^\d+$/.test(id)) {
      return reply.code(400).send({ error: 'id must be numeric' });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found' });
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
      return reply.code(400).send({ error: 'id must be numeric' });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found' });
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
      return reply.code(400).send({ error: 'id must be numeric' });
    }
    const posto = await getPostoById(Number(id));
    if (!posto) {
      return reply.code(404).send({ error: 'Posto not found' });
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
