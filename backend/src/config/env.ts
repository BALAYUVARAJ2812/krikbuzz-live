import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Resolve env files deterministically regardless of whether commands run from repo root or `backend/`.
const backendRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(backendRoot, '..');
const envCandidates = [
  path.join(backendRoot, '.env.local'),
  path.join(backendRoot, '.env'),
  path.join(repoRoot, '.env.local'),
  path.join(repoRoot, '.env'),
];

for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate, override: false });
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().optional().default(''),
  DATABASE_SSL: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((value) => value === 'true'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  WS_PATH: z.string().default('/ws'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(1000).default(3000),
  SIMULATOR_AUTO_START: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((value) => value === 'true'),
  AI_MODERATION_PROVIDER: z.enum(['gemini', 'openai', 'local']).default('gemini'),
  GEMINI_API_KEY: z.string().optional().default(''),
  AI_API_KEY: z.string().optional().default(''),
  AI_MODERATION_MODEL: z.string().optional().default(''),
  AI_MODERATION_TIMEOUT_MS: z.coerce.number().int().min(500).max(20000).default(8000),
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@krikbuzz.live'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'https://krikbuzz-live-gw14.vercel.app',
];

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

const configuredOrigins = parsed.data.CORS_ORIGIN.split(',')
  .map(normalizeOrigin)
  .filter((origin) => origin.length > 0 && origin !== '*');

export const env = {
  ...parsed.data,
  corsOrigins: Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...configuredOrigins])),
  isProduction: parsed.data.NODE_ENV === 'production',
};
