import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { createApp } from './app.js';
import { closePool } from './db.js';

const prevNodeEnv = process.env.NODE_ENV;
const prevRateMax = process.env.RATE_LIMIT_MAX;

describe('api contract (inject)', () => {
  let app: FastifyInstance;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.RATE_LIMIT_MAX = '1000';
    app = await createApp({ logger: false });
  });

  after(async () => {
    await app.close();
    await closePool();
    process.env.NODE_ENV = prevNodeEnv;
    if (prevRateMax == null) delete process.env.RATE_LIMIT_MAX;
    else process.env.RATE_LIMIT_MAX = prevRateMax;
  });

  it('serves root and openapi', async () => {
    const root = await app.inject({ method: 'GET', url: '/' });
    assert.equal(root.statusCode, 200);
    const body = root.json() as { openapi: string; endpoints: string[] };
    assert.equal(body.openapi, '/openapi.json');
    assert.ok(body.endpoints.includes('/postos/compare'));

    const oa = await app.inject({ method: 'GET', url: '/openapi.json' });
    assert.equal(oa.statusCode, 200);
    const spec = oa.json() as { openapi: string; paths: Record<string, unknown> };
    assert.equal(spec.openapi, '3.0.3');
    for (const path of [
      '/health',
      '/postos/nearby',
      '/postos/compare',
      '/postos/{id}',
      '/postos/{id}/precos',
      '/postos/{id}/fiscalizacoes',
      '/postos/{id}/pmqc',
    ]) {
      assert.ok(spec.paths[path], `missing openapi path ${path}`);
    }
  });

  it('openapi.json file matches served contract paths', () => {
    const file = JSON.parse(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../openapi.json'), 'utf8'),
    ) as { paths: Record<string, unknown> };
    assert.ok(file.paths['/postos/compare']);
    assert.ok(file.paths['/postos/{id}/precos']);
  });

  it('validates nearby and compare without hitting happy-path DB needs', async () => {
    const missing = await app.inject({ method: 'GET', url: '/postos/nearby' });
    assert.equal(missing.statusCode, 400);

    const badRange = await app.inject({
      method: 'GET',
      url: '/postos/nearby?lat=999&lng=0',
    });
    assert.equal(badRange.statusCode, 400);

    const compareBad = await app.inject({ method: 'GET', url: '/postos/compare?ids=1' });
    assert.equal(compareBad.statusCode, 400);

    const searchBad = await app.inject({ method: 'GET', url: '/postos' });
    assert.equal(searchBad.statusCode, 400);

    const notFound = await app.inject({ method: 'GET', url: '/nope' });
    assert.equal(notFound.statusCode, 404);
  });

  it('health reflects database connectivity', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { status: string; database: string };
    assert.ok(body.status === 'ok' || body.status === 'degraded');
    assert.ok(body.database === 'up' || body.database === 'down');
  });
});
