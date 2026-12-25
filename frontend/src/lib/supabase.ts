import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { frontendEnv } from '../config/env';

let browserClient: SupabaseClient | null = null;

export function isFrontendSupabaseConfigured(): boolean {
  return (
    frontendEnv.supabaseUrl.trim().length > 0 &&
    frontendEnv.supabaseAnonKey.trim().length > 0
  );
}

/**
 * Public browser-safe Supabase client (uses ONLY VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).
 * Returns null when env vars are missing so the app degrades cleanly instead of crashing on load.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isFrontendSupabaseConfigured()) {
    return null;
  }

  if (!browserClient) {
    browserClient = createClient(frontendEnv.supabaseUrl, frontendEnv.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return browserClient;
}
