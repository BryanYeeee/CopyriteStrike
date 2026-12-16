import { wrapAngle } from '../core/math';
import type { MotorSnapshot } from '../movement/types';
import type { RemoteFighters } from './RemoteFighters';
import {
  LOBBY_FULL, LOBBY_PATH, MAX_PLAYERS, UPDATE_INTERVAL_MS,
  type FighterState, type LobbyMessage, type Vec3,
} from './protocol';
import './lobby.css';

const CONNECT_TIMEOUT = 5_000;
const MAX_RETRY_DELAY = 30_000;
const PRODUCTION_FRONTEND = 'https://copyritestrike.bryanyee186.workers.dev';
const PRODUCTION_WORKER = 'wss://copyrite-strike-lobby.faiyad13ahmed.workers.dev';

export function lobbyUrl(): URL | null {
  const endpoint = import.meta.env.VITE_LOBBY_URL ||
    (window.location.origin === PRODUCTION_FRONTEND ? PRODUCTION_WORKER + LOBBY_PATH : '');
  if (!endpoint) return null;
  const url = new URL(endpoint, window.location.href);
  if (url.protocol === 'http:') url.protocol = 'ws:';
  if (url.protocol === 'https:') url.protocol = 'wss:';
  return url;
}

function roundVector([x, y, z]: Vec3): Vec3 {
  return [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100];
}

export class LobbyClient {
  private socket: WebSocket | null = null;
  private timer?: number;
  private joined = false;
  private retries = 0;
  private nextUpdate = 0;
  private lastUpdate = '';
  private readonly peers = new Set<string>();
  private readonly status = document.createElement('span');
  private readonly retry = document.createElement('button');

  constructor(ui: HTMLElement, private readonly url: URL, private readonly remotes: RemoteFighters) {
    const panel = document.createElement('div');
    panel.className = 'lobby-status';
    this.status.setAttribute('role', 'status');
    this.retry.type = 'button';
    this.retry.textContent = 'Retry';
    this.retry.addEventListener('click', () => this.connect());
    panel.append(this.status, this.retry);
    ui.append(panel);
    window.addEventListener('pagehide', () => this.disconnect());
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) this.connect();
    });
    this.connect();
  }

  publish(fighter: string, form: string | null, snapshot: MotorSnapshot): void {
    const socket = this.socket;
    if (!this.joined || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 0) return;
    const now = performance.now();
    if (now < this.nextUpdate) return;
    this.nextUpdate = now + UPDATE_INTERVAL_MS;
    const state: FighterState = {
      fighter, form,
      position: roundVector(snapshot.position.toArray()),
      velocity: roundVector(snapshot.velocity.toArray()),
      yaw: Math.round(wrapAngle(snapshot.facingYaw) * 1000) / 1000,
      pose: snapshot.pose,
      state: snapshot.stateId,
      progress: Math.max(0, Math.min(1, snapshot.stateProgress)),
      grounded: snapshot.grounded,
      attach: snapshot.attachPoint ? roundVector(snapshot.attachPoint.toArray()) : null,
    };
    const encoded = JSON.stringify(state);
    if (encoded === this.lastUpdate) return;
    socket.send(encoded);
    this.lastUpdate = encoded;
  }

  private connect(): void {
    this.disconnect();
    this.setStatus('Joining lobby…');
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.timer = window.setTimeout(() => socket.close(), CONNECT_TIMEOUT);
    socket.addEventListener('message', ({ data }) => {
      if (this.socket !== socket || typeof data !== 'string') return;
      this.receive(JSON.parse(data) as LobbyMessage);
    });
    socket.addEventListener('close', ({ code }) => {
      if (this.socket !== socket) return;
      this.disconnect();
      if (code === LOBBY_FULL) {
        this.setStatus('Lobby full · 7/7', true);
        return;
      }
      this.setStatus('Lobby disconnected · retrying…', true);
      const delay = Math.min(2000 * 2 ** this.retries++, MAX_RETRY_DELAY);
      this.timer = window.setTimeout(() => this.connect(), delay);
    });
  }

  private disconnect(): void {
    window.clearTimeout(this.timer);
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.joined = false;
    this.lastUpdate = '';
    this.nextUpdate = 0;
    this.peers.clear();
    this.remotes.clear();
  }

  private receive(message: LobbyMessage): void {
    switch (message.type) {
      case 'welcome':
        window.clearTimeout(this.timer);
        this.joined = true;
        this.retries = 0;
        for (const player of message.players) {
          this.peers.add(player.id);
          this.remotes.receive(player);
        }
        break;
      case 'join':
        this.peers.add(message.player.id);
        break;
      case 'state':
        this.remotes.receive(message.player);
        return;
      case 'leave':
        this.peers.delete(message.id);
        this.remotes.remove(message.id);
        break;
    }
    this.setStatus(`Lobby · ${this.peers.size + 1}/${MAX_PLAYERS}`);
  }

  private setStatus(text: string, canRetry = false): void {
    this.status.textContent = text;
    this.retry.hidden = !canRetry;
  }
}
