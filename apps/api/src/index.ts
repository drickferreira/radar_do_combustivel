import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { APP_NAME, type HealthStatus } from '@radar/shared';
import { closePool, pingDb } from './db.js';
import { postosRoutes } from './routes/postos.js';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const VERSION = process.env.npm_package_version ?? '0.2.0';

const openapiPath = join(dirname(fileURLToPath(import.meta.url)), '../openapi.json');
const openapi = JSON.parse(readFileSync(openapiPath, 'utf8')) as unknown;

async function main() {
  const app = Fastify({ logger: true });

  app.get('/health', async (): Promise<HealthStatus & { database: 'up' | 'down' }> => {
    let database: 'up' | 'down' = 'down';
    try {
      database = (await pingDb()) ? 'up' : 'down';
    } catch {
      database = 'down';
    }
    return {
      status: 'ok',
      service: 'radar-api',
      version: VERSION,
      timestamp: new Date().toISOString(),
      database,
    };
  });

  app.get('/', async () => ({
    name: APP_NAME,
    message: 'Radar do Combustível API',
    docs: '/openapi.json',
    endpoints: ['/health', '/postos/nearby', '/postos', '/postos/:id'],
  }));

  app.get('/openapi.json', async (_req, reply) => {
    reply.header('Cache-Control', 'public, max-age=300');
    return openapi;
  });

  await app.register(postosRoutes);

  const shutdown = async () => {
    await app.close();
    await closePool();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  await app.listen({ port: PORT, host: HOST });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
