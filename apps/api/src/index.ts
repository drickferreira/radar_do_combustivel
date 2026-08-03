import Fastify from 'fastify';
import { APP_NAME, type HealthStatus } from '@radar/shared';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const VERSION = process.env.npm_package_version ?? '0.0.0';

async function main() {
  const app = Fastify({ logger: true });

  app.get('/health', async (): Promise<HealthStatus> => ({
    status: 'ok',
    service: 'radar-api',
    version: VERSION,
    timestamp: new Date().toISOString(),
  }));

  app.get('/', async () => ({
    name: APP_NAME,
    message: 'hello',
    docs: '/health',
  }));

  await app.listen({ port: PORT, host: HOST });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
