export const frontendEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'Krikbuzz Live',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, ''),
} as const;
