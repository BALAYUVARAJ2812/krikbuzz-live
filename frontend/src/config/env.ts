export const frontendEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'Krikbuzz Live',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, ''),
  wsUrl: (import.meta.env.VITE_WS_URL || '').replace(/\/$/, ''),
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || '').trim(),
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim(),
} as const;
