import { DurableObject } from 'cloudflare:workers';
import {
  decodeFighterState, LOBBY_FULL, LOBBY_PATH, MAX_PLAYERS, MAX_UPDATE_LENGTH,
  type LobbyMessage, type LobbyPlayer,
} from '../src/multiplayer/protocol';

interface Env {
  LOBBY: DurableObjectNamespace<Lobby>;
  FRONTEND_ORIGIN: string;
}

interface Connection {
  player: LobbyPlayer;
  tokens: number;
  lastMessageAt: number;
}

const BURST = 4;
const REFILL_MS = 100;

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== LOBBY_PATH) return new Response('Not found', { status: 404 });
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket upgrade required', { status: 426 });
    }
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin && origin !== env.FRONTEND_ORIGIN) {
      return new Response('Forbidden origin', { status: 403 });
    }
    return env.LOBBY.getByName('global').fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class Lobby extends DurableObject<Env> {
  override async fetch(): Promise<Response> {
    const sockets = this.openSockets();
    const [client, server] = Object.values(new WebSocketPair());
    if (sockets.length >= MAX_PLAYERS) {
      server.accept();
      server.close(LOBBY_FULL, 'Lobby full');
      return new Response(null, { status: 101, webSocket: client });
    }

    const player: LobbyPlayer = { id: crypto.randomUUID(), state: null };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ player, tokens: BURST, lastMessageAt: Date.now() } satisfies Connection);
    this.send(server, {
      type: 'welcome',
      id: player.id,
      players: sockets.map((socket) => this.connection(socket).player),
    });
    this.broadcast({ type: 'join', player }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message !== 'string' || message.length > MAX_UPDATE_LENGTH) {
      socket.close(1008, 'Invalid lobby update');
      return;
    }

    const connection = this.connection(socket);
    const now = Date.now();
    const tokens = Math.min(BURST, connection.tokens + Math.max(0, now - connection.lastMessageAt) / REFILL_MS);
    if (tokens < 1) {
      socket.close(1008, 'Too many lobby updates');
      return;
    }
    const state = decodeFighterState(message);
    if (!state) {
      socket.close(1008, 'Invalid lobby update');
      return;
    }

    connection.tokens = tokens - 1;
    connection.lastMessageAt = now;
    connection.player.state = state;
    socket.serializeAttachment(connection);
    this.broadcast({ type: 'state', player: connection.player }, socket);
  }

  override webSocketClose(socket: WebSocket, code: number, reason: string): void {
    if (socket.readyState !== WebSocket.CLOSED && code !== 1006) socket.close(code, reason);
    this.broadcast({ type: 'leave', id: this.connection(socket).player.id }, socket);
  }

  private connection(socket: WebSocket): Connection {
    return socket.deserializeAttachment() as Connection;
  }

  private openSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN);
  }

  private send(socket: WebSocket, message: LobbyMessage): void {
    socket.send(JSON.stringify(message));
  }

  private broadcast(message: LobbyMessage, except: WebSocket): void {
    const encoded = JSON.stringify(message);
    for (const socket of this.openSockets()) {
      if (socket !== except) socket.send(encoded);
    }
  }
}
