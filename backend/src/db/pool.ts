import { Pool } from 'pg';
import { env } from '../config/env';
import type { DatabaseHealth } from '../types/api';

let pool: Pool | null = null;

export function isDatabaseConfigured(): boolean {
  return env.DATABASE_URL.trim().length > 0;
}

/**
 * Returns the shared PostgreSQL pool when DATABASE_URL is configured.
 * Throws if called before configuring database credentials.
 */
export function getDatabasePool(): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL is not configured.');
  }

  if (!pool) {
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });

    pool.on('error', (error) => {
      console.error('Unexpected PostgreSQL idle client error:', error.message);
    });
  }

  return pool;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (!isDatabaseConfigured()) {
    return {
      engine: 'postgresql',
      status: 'not_configured',
      message: 'DATABASE_URL is not set; skipping connection check.',
    };
  }

  const startedAt = Date.now();
  try {
    await getDatabasePool().query('SELECT 1');
    return {
      engine: 'postgresql',
      status: 'connected',
      latencyMs: Date.now() - startedAt,
      message: 'PostgreSQL connection verified.',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Connection failed.';
    return {
      engine: 'postgresql',
      status: 'unreachable',
      latencyMs: Date.now() - startedAt,
      message,
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
