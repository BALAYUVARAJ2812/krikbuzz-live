export type DatabaseConnectionStatus = 'not_configured' | 'connected' | 'unreachable';

export interface DatabaseHealth {
  engine: 'postgresql';
  status: DatabaseConnectionStatus;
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
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
