import type { Server as HttpServer } from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { env } from '../config/env';
import { verifySupabaseJwt } from '../db/supabase';
import type { ComputedScoreboard } from './cricketScoring';

export interface WsClientMeta {
  authenticated: boolean;
  userId?: string;
  matchSlug: string;
  lastSeq: number;
  subscribedAt: string;
}

export type WsEventType =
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

export interface WsEnvelope<T = unknown> {
  type: WsEventType;
  matchId?: string;
  seq?: number;
  timestamp: string;
  data: T;
}

export interface ReplayProviderResult {
  missedDeliveries: Array<{ sequenceNumber: number; payload: unknown }>;
  latestScoreboard: ComputedScoreboard | null;
  latestSequence: number;
  status?: string;
}

export type ReplayProvider = (
  matchSlug: string,
  afterSeq: number,
) => Promise<ReplayProviderResult | null>;

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<WebSocket, WsClientMeta>();
  private replayProvider: ReplayProvider | null = null;

  /**
   * Registers the repository-backed replay provider used whenever a client reconnects with `lastSeq`.
   */
  public setReplayProvider(provider: ReplayProvider): void {
    this.replayProvider = provider;
  }

  public attach(server: HttpServer): void {
    if (this.wss) return;

    this.wss = new WebSocketServer({
      server,
      path: env.WS_PATH,
    });

    this.wss.on('connection', (socket, req) => {
      void this.handleConnection(socket, req.url ?? env.WS_PATH);
    });

    console.log(`[ws-hub] WebSocket server attached on path ${env.WS_PATH}`);
  }

  private async handleConnection(socket: WebSocket, rawUrl: string): Promise<void> {
    const parsed = new URL(rawUrl, 'http://localhost');
    const matchSlug = (parsed.searchParams.get('match') || 'demo').trim();
    const token = parsed.searchParams.get('token')?.trim();
    const lastSeqRaw = Number(parsed.searchParams.get('lastSeq'));
    const hasLastSeq = parsed.searchParams.has('lastSeq') && Number.isFinite(lastSeqRaw) && lastSeqRaw >= 0;

    const meta: WsClientMeta = {
      authenticated: false,
      matchSlug,
      lastSeq: hasLastSeq ? Math.floor(lastSeqRaw) : 0,
      subscribedAt: new Date().toISOString(),
    };

    if (token) {
      const user = await verifySupabaseJwt(token);
      if (!user) {
        this.send(socket, {
          type: 'auth:error',
          timestamp: new Date().toISOString(),
          data: { message: 'Invalid or expired authentication token.' },
        });
        socket.close(4001, 'Unauthorized');
        return;
      }
      meta.authenticated = true;
      meta.userId = user.id;
    }

    this.clients.set(socket, meta);

    this.send(socket, {
      type: 'connected',
      matchId: matchSlug,
      timestamp: new Date().toISOString(),
      data: {
        authenticated: meta.authenticated,
        userId: meta.userId ?? null,
        matchId: matchSlug,
        lastSeq: meta.lastSeq,
      },
    });

    if (hasLastSeq) {
      await this.runReplay(socket, matchSlug, meta.lastSeq);
    }

    socket.on('message', (raw) => {
      void this.handleClientMessage(socket, raw.toString());
    });

    socket.on('close', () => {
      this.clients.delete(socket);
    });

    socket.on('error', () => {
      this.clients.delete(socket);
    });
  }

  private async runReplay(socket: WebSocket, matchSlug: string, afterSeq: number): Promise<void> {
    if (!this.replayProvider || socket.readyState !== WebSocket.OPEN) return;

    try {
      const result = await this.replayProvider(matchSlug, afterSeq);
      if (!result || socket.readyState !== WebSocket.OPEN) return;

      const meta = this.clients.get(socket);
      let replayedCount = 0;

      for (const item of result.missedDeliveries) {
        if (socket.readyState !== WebSocket.OPEN) return;
        this.send(socket, {
          type: 'ball:new',
          matchId: matchSlug,
          seq: item.sequenceNumber,
          timestamp: new Date().toISOString(),
          data: {
            ball: item.payload,
            replayed: true,
          },
        });
        if (meta && item.sequenceNumber > meta.lastSeq) {
          meta.lastSeq = item.sequenceNumber;
        }
        replayedCount += 1;
      }

      if (result.latestScoreboard) {
        this.send(socket, {
          type: 'score:update',
          matchId: matchSlug,
          seq: result.latestSequence,
          timestamp: new Date().toISOString(),
          data: {
            scoreboard: result.latestScoreboard,
            status: result.status ?? result.latestScoreboard.status,
            replayed: true,
          },
        });
      }

      if (meta && result.latestSequence > meta.lastSeq) {
        meta.lastSeq = result.latestSequence;
      }

      this.send(socket, {
        type: 'replay:complete',
        matchId: matchSlug,
        seq: result.latestSequence,
        timestamp: new Date().toISOString(),
        data: {
          afterSeq,
          replayedCount,
          latestSeq: result.latestSequence,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Replay failed.';
      console.error(`[ws-hub] Replay error for '${matchSlug}' afterSeq=${afterSeq}: ${message}`);
    }
  }

  private async handleClientMessage(socket: WebSocket, payloadText: string): Promise<void> {
    const meta = this.clients.get(socket);
    if (!meta) return;

    try {
      const parsed = JSON.parse(payloadText) as {
        type?: string;
        token?: string;
        matchId?: string;
        matchSlug?: string;
        lastSeq?: number;
      };

      if (parsed.type === 'subscribe') {
        const requestedMatch = (parsed.matchId || parsed.matchSlug || meta.matchSlug).trim() || 'demo';
        const hasLastSeq =
          typeof parsed.lastSeq === 'number' && Number.isFinite(parsed.lastSeq) && parsed.lastSeq >= 0;

        // Deduplicate: ignore redundant identical subscribe frame without replay request
        if (meta.matchSlug === requestedMatch && !hasLastSeq) {
          return;
        }

        meta.matchSlug = requestedMatch;
        if (hasLastSeq) {
          meta.lastSeq = Math.floor(parsed.lastSeq!);
          await this.runReplay(socket, requestedMatch, meta.lastSeq);
        }
        return;
      }

      if (parsed.type === 'auth' && typeof parsed.token === 'string') {
        const user = await verifySupabaseJwt(parsed.token.trim());
        if (!user) {
          meta.authenticated = false;
          meta.userId = undefined;
          this.send(socket, {
            type: 'auth:error',
            timestamp: new Date().toISOString(),
            data: { message: 'Invalid or expired authentication token.' },
          });
          return;
        }
        meta.authenticated = true;
        meta.userId = user.id;
        this.send(socket, {
          type: 'auth:ok',
          timestamp: new Date().toISOString(),
          data: { userId: user.id },
        });
      }
    } catch {
      // Ignore malformed client frames without crashing hub
    }
  }

  /**
   * Broadcasts an event to every client subscribed to `matchSlug`.
   * Automatically advances tracked `lastSeq` when `seq` is included.
   */
  public broadcastToMatch<T>(matchSlug: string, type: WsEventType, data: T, seq?: number): void {
    const envelope: WsEnvelope<T> = {
      type,
      matchId: matchSlug,
      ...(seq !== undefined ? { seq } : {}),
      timestamp: new Date().toISOString(),
      data,
    };
    const serialized = JSON.stringify(envelope);

    for (const [socket, meta] of this.clients.entries()) {
      if (socket.readyState === WebSocket.OPEN && meta.matchSlug === matchSlug) {
        socket.send(serialized);
        if (seq !== undefined && seq > meta.lastSeq) {
          meta.lastSeq = seq;
        }
      }
    }
  }

  public broadcastAll<T>(type: WsEventType, data: T): void {
    const envelope: WsEnvelope<T> = {
      type,
      timestamp: new Date().toISOString(),
      data,
    };
    const serialized = JSON.stringify(envelope);

    for (const socket of this.clients.keys()) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(serialized);
      }
    }
  }

  public getConnectedCount(): number {
    return this.clients.size;
  }

  public close(): void {
    if (this.wss) {
      this.wss.close();
      this.wss = null;
      this.clients.clear();
    }
  }

  private send<T>(socket: WebSocket, envelope: WsEnvelope<T>): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(envelope));
    }
  }
}

export const wsHub = new WsHub();
