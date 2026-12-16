export const LOBBY_PATH = '/api/lobby';
export const MAX_PLAYERS = 7;
export const LOBBY_FULL = 4007;
export const UPDATE_INTERVAL_MS = 125;
export const MAX_UPDATE_LENGTH = 1024;

export type Vec3 = [number, number, number];

export interface FighterState {
  fighter: string;
  form: string | null;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pose: string;
  state: string;
  progress: number;
  grounded: boolean;
  attach: Vec3 | null;
}

export interface LobbyPlayer {
  id: string;
  state: FighterState | null;
}

export type LobbyMessage =
  | { type: 'welcome'; id: string; players: LobbyPlayer[] }
  | { type: 'join'; player: LobbyPlayer }
  | { type: 'state'; player: LobbyPlayer }
  | { type: 'leave'; id: string };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function label(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9.:-]{1,64}$/i.test(value);
}

function bounded(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

function vector(value: unknown, limit: number): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every((part) => bounded(part, limit));
}

export function decodeFighterState(message: string): FighterState | null {
  if (message.length > MAX_UPDATE_LENGTH) return null;
  let value: unknown;
  try {
    value = JSON.parse(message);
  } catch {
    return null;
  }
  if (!record(value)) return null;
  const { fighter, form, position, velocity, yaw, pose, state, progress, grounded, attach } = value;
  if (
    !label(fighter) || (form !== null && !label(form)) ||
    !vector(position, 10_000) || !vector(velocity, 1_000) || !bounded(yaw, Math.PI + 0.001) ||
    !label(pose) || !label(state) || !bounded(progress, 1) || progress < 0 ||
    typeof grounded !== 'boolean' || (attach !== null && !vector(attach, 10_000))
  ) return null;
  return { fighter, form, position, velocity, yaw, pose, state, progress, grounded, attach };
}
