import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { env } from '../config/env';
import type { SupabaseHealth } from '../types/api';

let adminClient: SupabaseClient | null = null;
let publicClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return env.SUPABASE_URL.trim().length > 0 && env.SUPABASE_ANON_KEY.trim().length > 0;
}

export function isSupabaseAdminConfigured(): boolean {
  return env.SUPABASE_URL.trim().length > 0 && env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0;
}

/**
 * Browser-equivalent anon client on the backend (for safe public reads & JWT verification).
 * Never stores sessions on the server.
 */
export function getSupabasePublicClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be configured.');
  }

  if (!publicClient) {
    publicClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return publicClient;
}

/**
 * Privileged service-role client. BACKEND ONLY — NEVER expose this key or client to browsers.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (!isSupabaseAdminConfigured()) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.');
  }

  if (!adminClient) {
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return adminClient;
}

/**
 * Safe read-only connectivity check against Supabase (reads at most 1 match id, never leaks secrets).
 */
export async function checkSupabaseHealth(): Promise<SupabaseHealth> {
  if (!isSupabaseConfigured()) {
    return {
      status: 'not_configured',
      serviceRoleConfigured: isSupabaseAdminConfigured(),
      message: 'SUPABASE_URL or SUPABASE_ANON_KEY is not set; skipping connectivity check.',
    };
  }

  const startedAt = Date.now();
  try {
    const client = getSupabasePublicClient();
    const { error } = await client.from('matches').select('id').limit(1);

    if (error) {
      return {
        status: 'unreachable',
        serviceRoleConfigured: isSupabaseAdminConfigured(),
        latencyMs: Date.now() - startedAt,
        message: error.message,
      };
    }

    return {
      status: 'connected',
      serviceRoleConfigured: isSupabaseAdminConfigured(),
      latencyMs: Date.now() - startedAt,
      message: 'Supabase REST read check succeeded (matches).',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Supabase connection failed.';
    return {
      status: 'unreachable',
      serviceRoleConfigured: isSupabaseAdminConfigured(),
      latencyMs: Date.now() - startedAt,
      message,
    };
  }
}

/**
 * Verifies a Supabase Auth JWT sent by the frontend in Authorization: Bearer <token>.
 */
export async function verifySupabaseJwt(token: string): Promise<User | null> {
  if (!isSupabaseConfigured() || !token.trim()) return null;

  const { data, error } = await getSupabasePublicClient().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
