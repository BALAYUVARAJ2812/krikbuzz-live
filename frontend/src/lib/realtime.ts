import { frontendEnv } from '../config/env';
import { buildApiUrl } from './api';
import { getSupabaseClient } from './supabase';

export interface WsServerEvent<T = unknown> {
  type:
    | 'connected'
    | 'auth:ok'
    | 'auth:error'
    | 'match:update'
    | 'ball:new'
    | 'score:update'
    | 'match:status'
    | 'replay:complete'
    | 'chat:message'
    | 'chat:deleted'
    | 'prediction:locked'
    | 'prediction:scored'
    | 'leaderboard:update'
    | 'commentary:new'
    | 'innings:summary'
    | 'simulator:status';
  matchId?: string;
  seq?: number;
  timestamp: string;
  data: T;
}

/**
 * Fetches the active Supabase Auth access token directly from Supabase's managed session.
 * Never persists JWTs in custom localStorage keys.
 */
async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function authorizedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return fetch(buildApiUrl(path), {
    ...init,
    headers,
  });
}

/**
 * Deduplicates persisted or streamed items by unique `id` while preserving order.
 */
export function mergeUniqueById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Deduplicates and orders deliveries strictly by monotonic `sequence_number`.
 */
export function mergeDeliveriesBySequence<T extends { sequence_number: number }>(
  existing: T[],
  incoming: T[],
): T[] {
  const bySeq = new Map<number, T>();
  for (const item of existing) bySeq.set(item.sequence_number, item);
  for (const item of incoming) bySeq.set(item.sequence_number, item);
  return Array.from(bySeq.values()).sort((a, b) => a.sequence_number - b.sequence_number);
}

/**
 * Opens a reconnecting WebSocket subscription for a match room (`demo` or any slug).
 * Automatically tracks `lastSeq` and requests missed-delivery replay after any disconnect.
 */
export function connectMatchSocket(params: {
  matchSlug: string;
  initialLastSeq?: number;
  onEvent: (event: WsServerEvent) => void;
  onStatusChange?: (status: 'connecting' | 'open' | 'closed') => void;
}): () => void {
  let socket: WebSocket | null = null;
  let closedByCaller = false;
  let retryTimer: number | null = null;
  let retryDelayMs = 1500;
  let lastSeq = params.initialLastSeq ?? 0;
  let hasConnectedOnce = false;
  const seenSequences = new Set<number>();

  const open = async () => {
    if (closedByCaller) return;
    params.onStatusChange?.('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = await getAccessToken();

    let baseWsEndpoint: string;
    if (frontendEnv.wsUrl) {
      baseWsEndpoint = frontendEnv.wsUrl;
    } else if (frontendEnv.apiBaseUrl) {
      baseWsEndpoint = `${frontendEnv.apiBaseUrl.replace(/^http/i, 'ws')}/ws`;
    } else {
      baseWsEndpoint = `${protocol}//${window.location.host}/ws`;
    }

    const wsUrl = new URL(baseWsEndpoint);
    wsUrl.searchParams.set('match', params.matchSlug);
    if (hasConnectedOnce || lastSeq > 0) {
      wsUrl.searchParams.set('lastSeq', String(lastSeq));
    }
    if (token) {
      wsUrl.searchParams.set('token', token);
    }

    socket = new WebSocket(wsUrl.toString());

    socket.onopen = () => {
      hasConnectedOnce = true;
      retryDelayMs = 1500;
      params.onStatusChange?.('open');
    };

    socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as WsServerEvent;

        // Prevent duplicate delivery processing on replay/reconnect
        if (parsed.type === 'ball:new' && typeof parsed.seq === 'number') {
          if (seenSequences.has(parsed.seq)) {
            return;
          }
          seenSequences.add(parsed.seq);
          if (parsed.seq > lastSeq) {
            lastSeq = parsed.seq;
          }
        } else if (parsed.type === 'score:update' && typeof parsed.seq === 'number') {
          if (parsed.seq > lastSeq) {
            lastSeq = parsed.seq;
          }
        } else if (parsed.type === 'match:status' && parsed.seq === 0) {
          // Match reset clears sequence tracking
          seenSequences.clear();
          lastSeq = 0;
        }

        params.onEvent(parsed);
      } catch {
        // Ignore malformed payloads
      }
    };

    socket.onclose = () => {
      params.onStatusChange?.('closed');
      if (!closedByCaller) {
        retryTimer = window.setTimeout(() => void open(), retryDelayMs);
        retryDelayMs = Math.min(10_000, retryDelayMs * 1.5);
      }
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  void open();

  return () => {
    closedByCaller = true;
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    socket?.close();
  };
}
