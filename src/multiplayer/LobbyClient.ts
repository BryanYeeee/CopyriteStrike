import { wrapAngle } from '../core/math';
import type { MotorSnapshot } from '../movement/types';
import type { PracticeCommand } from './dummyProtocol';
import type { LobbyEffects } from './LobbyEffects';
import type { SharedPractice } from './SharedPractice';
import type { RemoteFighters } from './RemoteFighters';
import {
  MAX_COMMANDS, LOBBY_FULL, LOBBY_PATH, MAX_PLAYERS, UPDATE_INTERVAL_MS,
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
  private lastPractice = '';
  private id: string | null = null;
  private host: string | null = null;
  private readonly commands: PracticeCommand[] = [];
  private readonly peers = new Set<string>();
  private readonly status = document.createElement('span');
  private readonly retry = document.createElement('button');

  constructor(
    ui: HTMLElement,
    private readonly url: URL,
    private readonly remotes: RemoteFighters,
    private readonly practice: SharedPractice,
    private readonly effects: LobbyEffects,
  ) {
    const panel = document.createElement('div');
    panel.className = 'lobby-status';
    this.status.setAttribute('role', 'status');
    this.retry.type = 'button';
    this.retry.textContent = 'Retry';
    this.retry.addEventListener('click', () => this.connect());
    panel.append(this.status, this.retry);
    ui.append(panel);
    document.addEventListener('visibilitychange', () => this.publishVisibility());
    window.addEventListener('pagehide', () => this.disconnect());
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) this.connect();
    });
    this.connect();
  }

  fighterChanged(): void { this.effects.fighterChanged(); }

  practiceCommand(command: PracticeCommand): void {
    if (!this.joined || this.host === this.id) this.practice.apply(command);
    else if (this.commands.length < MAX_COMMANDS * 2) {
      if (command.type === 'effect') {
        const pending = this.commands.findIndex((entry) =>
          entry.type === 'effect' && entry.id === command.id && entry.effect.kind === command.effect.kind,
        );
        if (pending !== -1) this.commands.splice(pending, 1);
      }
      this.commands.push(command);
    }
  }

  publish(fighter: string, form: string | null, snapshot: MotorSnapshot, radius: number, height: number): void {
    const socket = this.socket;
    if (!this.joined || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 0) return;
    const now = performance.now();
    if (now < this.nextUpdate) return;
    this.nextUpdate = now + UPDATE_INTERVAL_MS;
    const state: FighterState = {
      fighter, form, radius, height,
      aim: roundVector(snapshot.aimDir.toArray()),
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
    const practice = this.host === this.id ? this.practice.capture() : undefined;
    const practiceEncoded = practice ? JSON.stringify(practice) : '';
    const effects = this.effects.drain();
    const commands = this.commands.length ? this.commands.splice(0, MAX_COMMANDS) : undefined;
    const stateChanged = encoded !== this.lastUpdate;
    const practiceChanged = practiceEncoded !== this.lastPractice;
    if (!stateChanged && !practiceChanged && !effects && !commands) return;
    socket.send(JSON.stringify({
      state: stateChanged ? state : undefined,
      practice: practiceChanged ? practice : undefined,
      effects, commands,
    }));
    this.lastUpdate = encoded;
    this.lastPractice = practiceEncoded;
  }

  private publishVisibility(): void {
    const socket = this.socket;
    if (!this.joined || socket?.readyState !== WebSocket.OPEN) return;
    const practice = this.host === this.id ? this.practice.capture() : undefined;
    socket.send(JSON.stringify({ visible: !document.hidden, practice }));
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
    socket?.close(1000);
    this.joined = false;
    this.lastUpdate = '';
    this.lastPractice = '';
    this.commands.length = 0;
    this.id = this.host = null;
    this.practice.setFollowing(null);
    this.effects.setConnected(false);
    this.nextUpdate = 0;
    this.peers.clear();
    this.remotes.clear();
  }

  private receive(message: LobbyMessage): void {
    switch (message.type) {
      case 'welcome':
        window.clearTimeout(this.timer);
        this.joined = true;
        this.id = message.id;
        this.setHost(message.host);
        if (message.practice && message.host !== this.id) this.practice.receive(message.practice);
        this.effects.setConnected(true);
        this.publishVisibility();
        this.retries = 0;
        for (const player of message.players) {
          this.peers.add(player.id);
          this.remotes.receive(player);
        }
        break;
      case 'join':
        this.peers.add(message.player.id);
        break;
      case 'state': {
        const { id, state } = message.player;
        this.remotes.receive({ id, state }, message.stride);
        if (message.effects) this.effects.receive(id, message.effects);
        return;
      }
      case 'practice':
        if (this.host !== this.id) this.practice.receive(message.state);
        return;
      case 'practiceCommands':
        if (this.host === this.id) {
          for (const command of message.commands) this.practice.apply(command, message.source);
        }
        return;
      case 'host':
        if (message.practice && this.host !== this.id) this.practice.receive(message.practice);
        this.setHost(message.id);
        return;
      case 'leave':
        this.peers.delete(message.id);
        this.remotes.remove(message.id);
        this.effects.remove(message.id);
        break;
    }
    this.setStatus(`Lobby · ${this.peers.size + 1}/${MAX_PLAYERS}`);
  }

  private setHost(host: string | null): void {
    if (this.host === host) return;
    this.host = host;
    if (host === this.id) {
      this.practice.setFollowing(null);
      for (const command of this.commands.splice(0)) this.practice.apply(command);
    } else this.practice.setFollowing((command) => this.practiceCommand(command));
  }

  private setStatus(text: string, canRetry = false): void {
    this.status.textContent = text;
    this.retry.hidden = !canRetry;
  }
}
