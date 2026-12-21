import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance } from 'fastify';
import { APP_NAME, type HealthStatus } from '@radar/shared';
import { pingDb } from './db.js';
import { postosRoutes } from './routes/postos.js';
import { contatoRoutes } from './routes/contato.js';

const openapiPath = join(dirname(fileURLToPath(import.meta.url)), '../openapi.json');
const openapi = JSON.parse(readFileSync(openapiPath, 'utf8')) as unknown;

export type CreateAppOptions = {
  logger?: boolean;
};

export async function createApp(opts: CreateAppOptions = {}): Promise<FastifyInstance> {
  const version = process.env.npm_package_version ?? '0.5.0';
  const nodeEnv = process.env.NODE_ENV ?? 'production';
  const enableSwaggerUi = nodeEnv === 'development';

  const app = Fastify({
    logger: opts.logger ?? true,
    trustProxy: true,
    bodyLimit: Number(process.env.BODY_LIMIT_BYTES ?? 1_048_576),
    requestTimeout: Number(process.env.REQUEST_TIMEOUT_MS ?? 30_000),
  });

  await app.register(helmet, {
    global: true,
    contentSecurityPolicy: enableSwaggerUi ? false : undefined,
  });

  const corsEnv = process.env.CORS_ORIGIN;
  const corsOrigin =
    corsEnv == null
      ? nodeEnv === 'development'
      : corsEnv === 'true'
        ? true
        : corsEnv === 'false'
          ? false
          : corsEnv;
  await app.register(cors, { origin: corsOrigin });

  await app.register(rateLimit, {
    max: Number(process.env.RATE_LIMIT_MAX ?? 120),
    timeWindow: process.env.RATE_LIMIT_WINDOW ?? '1 minute',
  });

  if (enableSwaggerUi) {
    await app.register(swagger, {
      mode: 'static',
      specification: {
        path: openapiPath,
        baseDir: dirname(openapiPath),
      },
    });
    await app.register(swaggerUi, {
      routePrefix: '/docs',
      staticCSP: true,
      uiConfig: {
        docExpansion: 'list',
        deepLinking: true,
      },
    });
  }

  app.setErrorHandler((err, _req, reply) => {
    const e = err as Error & { statusCode?: number };
    const statusCode = typeof e.statusCode === 'number' ? e.statusCode : 500;
    if (statusCode >= 500) {
      app.log.error(e);
    }
    return reply.code(statusCode).send({
      error: statusCode >= 500 ? 'Internal Server Error' : e.message,
      statusCode,
    });
  });

  app.setNotFoundHandler((_req, reply) => {
    return reply.code(404).send({ error: 'Not Found', statusCode: 404 });
  });

  app.get('/health', async (): Promise<HealthStatus & { database: 'up' | 'down' }> => {
    let database: 'up' | 'down' = 'down';
    try {
      database = (await pingDb()) ? 'up' : 'down';
    } catch {
      database = 'down';
    }
    return {
      status: database === 'up' ? 'ok' : 'degraded',
      service: 'radar-api',
      version,
      timestamp: new Date().toISOString(),
      database,
    };
  });

  app.get('/ready', async (_req, reply) => {
    try {
      const up = await pingDb();
      if (!up) {
        return reply.code(503).send({ ready: false, database: 'down' });
      }
      return { ready: true, database: 'up' };
    } catch {
      return reply.code(503).send({ ready: false, database: 'down' });
    }
  });

  app.get('/', async () => ({
    name: APP_NAME,
    message: 'Radar do Combustível API',
    env: nodeEnv,
    docs: enableSwaggerUi ? '/docs' : null,
    openapi: '/openapi.json',
    endpoints: [
      '/health',
      '/ready',
      '/postos/nearby',
      '/postos/compare',
      '/postos',
      '/postos/:id',
      '/postos/:id/precos',
      '/postos/:id/fiscalizacoes',
      '/postos/:id/pmqc',
      'POST /contato',
    ],
  }));

  app.get('/openapi.json', async (_req, reply) => {
    reply.header('Cache-Control', 'public, max-age=300');
    return openapi;
  });

  await app.register(postosRoutes);
  await app.register(contatoRoutes);
  return app;
}
