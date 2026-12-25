import { frontendEnv } from '../config/env';

export interface DatabaseHealth {
  engine: 'postgresql';
  status: 'not_configured' | 'connected' | 'unreachable';
  latencyMs?: number;
  message: string;
}

export interface SupabaseHealth {
  status: 'not_configured' | 'connected' | 'unreachable';
  serviceRoleConfigured: boolean;
  latencyMs?: number;
  message: string;
}

export interface HealthResponse {
  service: string;
  version: string;
  status: 'ok';
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: DatabaseHealth;
  supabase: SupabaseHealth;
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${frontendEnv.apiBaseUrl}${normalizedPath}`;
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(buildApiUrl('/api/v1/health'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }

  return (await response.json()) as HealthResponse;
}
