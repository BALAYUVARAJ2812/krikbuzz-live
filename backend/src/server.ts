import { createApp } from './app';
import { env } from './config/env';
import { closeDatabasePool, isDatabaseConfigured } from './db/pool';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(
    `[krikbuzz-live-api] Listening on http://localhost:${env.PORT} (${env.NODE_ENV}) | DB configured: ${isDatabaseConfigured()}`,
  );
});

async function shutdown(signal: string) {
  console.log(`[krikbuzz-live-api] Received ${signal}, shutting down...`);
  server.close(async () => {
    await closeDatabasePool();
    process.exit(0);
  });

  setTimeout(() => {
    console.error('[krikbuzz-live-api] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 5_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
