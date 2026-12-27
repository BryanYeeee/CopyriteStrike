import { DurableObject } from 'cloudflare:workers';
import {
  decodeLobbyUpdate, LOBBY_FULL, LOBBY_PATH, MAX_PLAYERS, MAX_UPDATE_LENGTH,
  type LobbyMessage, type LobbyPlayer,
} from '../src/multiplayer/protocol';
import type { PracticeState } from '../src/multiplayer/dummyProtocol';
import { movementStride } from '../src/multiplayer/interest';
import { rememberLook } from '../src/multiplayer/effectProtocol';

interface Env {
  LOBBY: DurableObjectNamespace<Lobby>;
  FRONTEND_ORIGIN: string;
}

interface Connection {
  player: LobbyPlayer;
  joinedAt: number;
  visible: boolean;
  practice?: PracticeState;
  tokens: number;
  lastMessageAt: number;
  movementTick?: number;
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
    const now = Date.now();
    const joinedAt = Math.max(now, ...sockets.map((socket) => this.connection(socket).joinedAt + 1));
    server.serializeAttachment({ player, joinedAt, visible: false, tokens: BURST, lastMessageAt: now } satisfies Connection);
    const host = this.host(sockets);
    this.send(server, {
      type: 'welcome',
      id: player.id,
      host: host?.connection.player.id ?? player.id,
      practice: host?.connection.practice,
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
    const sockets = this.openSockets();
    const now = Date.now();
    const tokens = Math.min(BURST, connection.tokens + Math.max(0, now - connection.lastMessageAt) / REFILL_MS);
    if (tokens < 1) {
      socket.close(1008, 'Too many lobby updates');
      return;
    }
    const update = decodeLobbyUpdate(message);
    if (!update) {
      socket.close(1008, 'Invalid lobby update');
      return;
    }

    connection.tokens = tokens - 1;
    connection.lastMessageAt = now;
    const { state, effects, practice, commands, visible } = update;
    // Movement-only packets do not need a second pass over all attachments to elect a host.
    const previous = practice || commands?.length || visible !== undefined ? this.host(sockets) : undefined;
    const previousState = connection.player.state;
    if (state) {
      connection.movementTick = ((connection.movementTick ?? 0) + 1) % 4;
      if (connection.player.state?.fighter !== state.fighter) connection.player.look = [];
      connection.player.state = state;
    }
    if (effects) {
      connection.player.look = effects.reduce(rememberLook, connection.player.look ?? []);
    }
    const wasHost = previous?.socket === socket;
    if (wasHost && practice) connection.practice = practice;
    if (visible !== undefined) connection.visible = visible;
    socket.serializeAttachment(connection);
    const host = visible === undefined ? previous : this.host(sockets);
    if (host && previous && host.socket !== previous.socket) {
      this.transferPractice(host, wasHost ? connection.practice : previous.connection.practice);
    } else if (wasHost && practice) {
      this.broadcast({ type: 'practice', state: practice }, socket);
    }
    // Persistent looks are already sent on welcome. Live effects, including
    // projectiles from distant players, always carry the latest full-rate pose.
    const player = { id: connection.player.id, state: connection.player.state };
    if (effects?.length) {
      this.broadcast({ type: 'state', player, effects }, socket);
    } else if (state) {
      const packets: string[] = [];
      for (const peer of sockets) {
        if (peer === socket) continue;
        const stride = movementStride(previousState, state, this.connection(peer).player.state, connection.movementTick ?? 0);
        if (!stride) continue;
        packets[stride] ??= JSON.stringify({ type: 'state', player, stride: stride === 1 ? undefined : stride } satisfies LobbyMessage);
        peer.send(packets[stride]);
      }
    }
    if (host && host.socket !== socket && commands?.length) {
      this.send(host.socket, { type: 'practiceCommands', source: connection.player.id, commands });
    }
  }

  override webSocketClose(socket: WebSocket): void {
    const sockets = this.openSockets().filter((peer) => peer !== socket);
    const previous = this.host([...sockets, socket]);
    const host = this.host(sockets);
    if (host && previous?.socket === socket) this.transferPractice(host, previous.connection.practice);
    this.broadcast({ type: 'leave', id: this.connection(socket).player.id }, socket);
    if (socket.readyState !== WebSocket.CLOSED) socket.close();
  }

  private host(sockets: WebSocket[]): { socket: WebSocket; connection: Connection } | undefined {
    return sockets.map((socket) => ({ socket, connection: this.connection(socket) })).sort((a, b) =>
      Number(b.connection.visible) - Number(a.connection.visible) ||
      a.connection.joinedAt - b.connection.joinedAt ||
      a.connection.player.id.localeCompare(b.connection.player.id),
    )[0];
  }

  private transferPractice(host: { socket: WebSocket; connection: Connection }, practice?: PracticeState): void {
    host.connection.practice = practice;
    host.socket.serializeAttachment(host.connection);
    this.broadcast({ type: 'host', id: host.connection.player.id, practice });
  }

  private connection(socket: WebSocket): Connection {
    const connection = socket.deserializeAttachment() as Connection;
    connection.joinedAt ??= connection.lastMessageAt;
    connection.visible ??= true;
    return connection;
  }

  private openSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN);
  }

  private send(socket: WebSocket, message: LobbyMessage): void {
    socket.send(JSON.stringify(message));
  }

  private broadcast(message: LobbyMessage, except?: WebSocket): void {
    const encoded = JSON.stringify(message);
    for (const socket of this.openSockets()) {
      if (socket !== except) socket.send(encoded);
    }
  }
}
