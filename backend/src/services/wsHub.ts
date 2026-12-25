import type { Server as HttpServer } from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { env } from '../config/env';
import { verifySupabaseJwt } from '../db/supabase';

export interface WsClientMeta {
  authenticated: boolean;
  userId?: string;
  matchSlug: string;
}

export type WsEventType =
  | 'connected'
  | 'auth:ok'
  | 'auth:error'
  | 'match:ball'
  | 'match:reset'
  | 'chat:message'
  | 'chat:deleted'
  | 'prediction:scored'
  | 'simulator:status';

interface WsEnvelope<T = unknown> {
  type: WsEventType;
  matchSlug?: string;
  timestamp: string;
  data: T;
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<WebSocket, WsClientMeta>();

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

    const meta: WsClientMeta = {
      authenticated: false,
      matchSlug,
    };

    // If a client supplies a JWT on connect, verify it server-side immediately.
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
      matchSlug,
      timestamp: new Date().toISOString(),
      data: {
        authenticated: meta.authenticated,
        userId: meta.userId ?? null,
        matchSlug,
      },
    });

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

  private async handleClientMessage(socket: WebSocket, payloadText: string): Promise<void> {
    const meta = this.clients.get(socket);
    if (!meta) return;

    try {
      const parsed = JSON.parse(payloadText) as {
        type?: string;
        token?: string;
        matchSlug?: string;
      };

      if (parsed.type === 'subscribe' && typeof parsed.matchSlug === 'string') {
        meta.matchSlug = parsed.matchSlug.trim() || 'demo';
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

  public broadcastToMatch<T>(matchSlug: string, type: WsEventType, data: T): void {
    const envelope: WsEnvelope<T> = {
      type,
      matchSlug,
      timestamp: new Date().toISOString(),
      data,
    };
    const serialized = JSON.stringify(envelope);

    for (const [socket, meta] of this.clients.entries()) {
      if (socket.readyState === WebSocket.OPEN && meta.matchSlug === matchSlug) {
        socket.send(serialized);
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
