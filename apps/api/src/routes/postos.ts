import type { FastifyInstance } from 'fastify';
import {
  findNearby,
  getPostoById,
  listFiscalizacoes,
  listPmqc,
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
    });

    reply.header('Cache-Control', 'public, max-age=30');
    return {
      query: { lat, lng, radiusMeters, limit, uf: q.uf ?? null, bandeira: q.bandeira ?? null },
      count: items.length,
      items,
    };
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
