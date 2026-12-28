import { DUMMY_IDS, type DummyState, type PracticeCommand, type PracticeState } from './dummyProtocol';
import type { LobbyEffect } from './effectProtocol';

export const LOBBY_PATH = '/api/lobby';
export const MAX_PLAYERS = 7;
export const LOBBY_FULL = 4007;
export const UPDATE_INTERVAL_MS = 125;
export const MAX_UPDATE_LENGTH = 32_768;
export const MAX_EFFECTS = 48;
export const MAX_COMMANDS = 48;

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
  aim: Vec3;
  radius: number;
  height: number;
}

export interface LobbyPlayer {
  id: string;
  state: FighterState | null;
  look?: LobbyEffect[];
}

export interface LobbyUpdate {
  state?: FighterState;
  effects?: LobbyEffect[];
  practice?: PracticeState;
  commands?: PracticeCommand[];
  visible?: boolean;
}

export type LobbyMessage =
  | { type: 'welcome'; id: string; host: string; players: LobbyPlayer[]; practice?: PracticeState }
  | { type: 'join'; player: LobbyPlayer }
  | { type: 'state'; player: LobbyPlayer; effects?: LobbyEffect[]; stride?: 2 | 4 }
  | { type: 'practice'; state: PracticeState }
  | { type: 'practiceCommands'; source: string; commands: PracticeCommand[] }
  | { type: 'host'; id: string; practice?: PracticeState }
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

function range(value: unknown, min: number, max: number): value is number {
  return bounded(value, max) && value >= min;
}

function vector(value: unknown, limit: number): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every((part) => bounded(part, limit));
}

function point(value: Record<string, unknown>, limit = 10_000): boolean {
  return bounded(value.x, limit) && bounded(value.y, limit) && bounded(value.z, limit);
}

function optional<T>(value: unknown, valid: (value: unknown) => value is T): value is T | undefined {
  return value === undefined || valid(value);
}

function fighterState(value: unknown): value is FighterState {
  if (!record(value)) return false;
  const { fighter, form, position, velocity, yaw, pose, state, progress, grounded, attach, aim, radius, height } = value;
  return label(fighter) && (form === null || label(form)) &&
    vector(position, 10_000) && vector(velocity, 1_000) && bounded(yaw, Math.PI + 0.001) &&
    label(pose) && label(state) && range(progress, 0, 1) && typeof grounded === 'boolean' &&
    (attach === null || vector(attach, 10_000)) && vector(aim, 1) &&
    range(radius, 0.1, 10) && range(height, radius * 2, 30);
}

function dummyState(value: unknown): value is DummyState {
  return record(value) && vector(value.position, 10_000) && vector(value.velocity, 1_000) &&
    range(value.percent, 0, 999) && typeof value.grounded === 'boolean' &&
    range(value.hitstun, 0, 120) && range(value.hitstop, -1, 120) && range(value.landedSpeed, 0, 1_000) &&
    (value.effect === null || label(value.effect)) && range(value.reset, 0, Number.MAX_SAFE_INTEGER) &&
    (value.stick === undefined || typeof value.stick === 'boolean') &&
    (value.bounce === undefined || typeof value.bounce === 'boolean');
}

function practiceState(value: unknown): value is PracticeState {
  return record(value) && typeof value.allyEnabled === 'boolean' &&
    Array.isArray(value.dummies) && value.dummies.length === DUMMY_IDS.length && value.dummies.every(dummyState);
}

function command(value: unknown): value is PracticeCommand {
  if (!record(value)) return false;
  if (value.type === 'reset' || value.type === 'toggleAlly') return true;
  const { id, motion } = value;
  if (!DUMMY_IDS.some((dummy) => dummy === id)) return false;
  if (value.type === 'effect') {
    const e = value.effect;
    return record(e) && ['burn', 'curse', 'slow', 'root', 'speed', 'regen', 'damageBoost', 'damageBuffer'].some((kind) => kind === e.kind) &&
      range(e.magnitude, 0, 1_000) && range(e.duration, 0, 120) &&
      (e.interval === undefined || range(e.interval, 0.01, 120));
  }
  if (value.type !== 'dummy' || !record(motion)) return false;
  if (motion.type === 'percent') return bounded(motion.delta, 999);
  if (!vector(motion.velocity, 1_000)) return false;
  return motion.type === 'push' || (motion.type === 'launch' &&
    range(motion.hitstun, 0, 120) && range(motion.hitstop, 0, 120) && optional(motion.effect, label) &&
    (motion.landing === undefined || motion.landing === 'stick' || motion.landing === 'bounce'));
}

function effect(value: unknown): value is LobbyEffect {
  if (!record(value)) return false;
  if (value.type === 'shotEnd') return range(value.serial, 1, Number.MAX_SAFE_INTEGER) && range(value.age, 0, 121);
  if (value.type === 'shot') {
    const { kind } = value;
    return range(value.serial, 1, Number.MAX_SAFE_INTEGER) && vector(value.position, 10_000) &&
      vector(value.velocity, 1_000) && bounded(value.power, 10) && record(kind) && label(kind.id) &&
      range(kind.radius, 0, 32) && range(kind.straightTime, 0, 120) && bounded(kind.gravity, 1_000) &&
      range(kind.lifetime, 0, 120) && typeof kind.splat === 'boolean' &&
      (kind.look === undefined || ['sheet', 'hidden', 'burst', 'water', 'rock', 'flame', 'bolt'].some((look) => look === kind.look)) &&
      (kind.strand === undefined || typeof kind.strand === 'boolean') &&
      (kind.blink === undefined || typeof kind.blink === 'boolean') &&
      (kind.tint === undefined || range(kind.tint, 0, 0xffffff));
  }
  const p = value.payload;
  if (!record(p)) return false;
  switch (value.type) {
    case 'ability:used':
      return label(p.ability) && optional(p.variant, label) && (p.hand === undefined || p.hand === 'L' || p.hand === 'R') &&
        ([p.x, p.y, p.z].every((v) => v === undefined) || point(p)) &&
        (p.radius === undefined || range(p.radius, 0, 200)) &&
        (p.ability !== '4v4t4r.element' || ['air', 'water', 'earth', 'fire'].some((element) => element === p.variant)) &&
        (p.duration === undefined || range(p.duration, 0, 120)) && (p.charge === undefined || range(p.charge, 0, 1));
    case 'ability:ring':
      return point(p) && range(p.start, 0, 500) && range(p.reach, 0, 500) && range(p.duration, 0.001, 120) &&
        range(p.width, 0, 100) && range(p.height, 0, 100) && range(p.grain, 0, 100) &&
        (p.limit === undefined || range(p.limit, 0, 500));
    case 'combat:slammed': return point(p) && label(p.target);
    case 'ability:charging': return label(p.ability) && typeof p.active === 'boolean';
    case 'ability:attached':
    case 'ability:released': return label(p.ability) && optional(p.anchorId, label) && bounded(p.speed, 1_000);
    case 'movement:jumped':
      return ['ground', 'coyote', 'slide', 'buffered', 'zip', 'wall'].some((kind) => kind === p.kind);
    case 'movement:airJumped':
      return ['front', 'back', 'left', 'right'].some((flip) => flip === p.flip) &&
        record(p.dir) && bounded(p.dir.x, 2) && bounded(p.dir.z, 2);
    case 'movement:airRolled':
    case 'movement:rollStarted': return record(p.dir) && bounded(p.dir.x, 2) && bounded(p.dir.z, 2);
    case 'movement:landed': return bounded(p.impactSpeed, 1_000);
    case 'movement:slideStarted': return bounded(p.speed, 1_000);
    case 'combat:hit':
      return point(p) && label(p.source) && label(p.target) && label(p.ability) &&
        range(p.percent, 0, 999) && range(p.damage, 0, 999) && range(p.launchSpeed, 0, 1_000);
    case 'combat:impact':
      return point(p) && label(p.kind) && bounded(p.nx, 2) && bounded(p.ny, 2) && bounded(p.nz, 2) &&
        (p.splat === undefined || typeof p.splat === 'boolean');
    case 'combat:explosion':
      return point(p) && range(p.radius, 0, 200) && (p.particlesOnly === undefined || typeof p.particlesOnly === 'boolean');
    default: return false;
  }
}

function items<T>(value: unknown, max: number, valid: (value: unknown) => value is T): value is T[] {
  return Array.isArray(value) && value.length <= max && value.every(valid);
}

export function decodeLobbyUpdate(message: string): LobbyUpdate | null {
  if (message.length > MAX_UPDATE_LENGTH) return null;
  let value: unknown;
  try {
    value = JSON.parse(message);
  } catch {
    return null;
  }
  if (!record(value)) return null;
  const { state, effects, practice, commands, visible } = value;
  if (
    (visible !== undefined && typeof visible !== 'boolean') ||
    !optional(state, fighterState) || !optional(practice, practiceState) ||
    (effects !== undefined && !items(effects, MAX_EFFECTS, effect)) ||
    (commands !== undefined && !items(commands, MAX_COMMANDS, command))
  ) return null;
  return { state, effects, practice, commands, visible };
}
