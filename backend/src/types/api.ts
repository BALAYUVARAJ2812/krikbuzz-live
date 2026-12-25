export type ConnectionStatus = 'not_configured' | 'connected' | 'unreachable';

export interface DatabaseHealth {
  engine: 'postgresql';
  status: ConnectionStatus;
  latencyMs?: number;
  message: string;
}

export interface SupabaseHealth {
  status: ConnectionStatus;
  serviceRoleConfigured: boolean;
  latencyMs?: number;
  message: string;
}

export interface HealthPayload {
  service: string;
  version: string;
  status: 'ok';
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: DatabaseHealth;
  supabase: SupabaseHealth;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
