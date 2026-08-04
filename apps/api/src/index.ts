import { closePool } from './db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV ?? 'production';

async function main() {
  const app = await createApp();

  const shutdown = async () => {
    await app.close();
    await closePool();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  await app.listen({ port: PORT, host: HOST });
  if (NODE_ENV === 'development') {
    app.log.info('Swagger UI enabled at /docs (NODE_ENV=development)');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
