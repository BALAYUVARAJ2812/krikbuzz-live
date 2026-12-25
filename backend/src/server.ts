import { createApp } from './app';
import { env } from './config/env';
import { closeDatabasePool, isDatabaseConfigured } from './db/pool';
import { isSupabaseConfigured } from './db/supabase';
import { ballSimulator } from './services/ballSimulator';
import { wsHub } from './services/wsHub';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(
    `[krikbuzz-live-api] Listening on http://localhost:${env.PORT} (${env.NODE_ENV}) | DB: ${isDatabaseConfigured()} | Supabase: ${isSupabaseConfigured()}`,
  );
});

wsHub.attach(server);

if (env.SIMULATOR_AUTO_START && isDatabaseConfigured()) {
  ballSimulator.start();
} else if (env.SIMULATOR_AUTO_START && !isDatabaseConfigured()) {
  console.warn('[simulator] SIMULATOR_AUTO_START=true ignored because DATABASE_URL is not set.');
}

async function shutdown(signal: string) {
  console.log(`[krikbuzz-live-api] Received ${signal}, shutting down...`);
  ballSimulator.stop();
  wsHub.close();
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
