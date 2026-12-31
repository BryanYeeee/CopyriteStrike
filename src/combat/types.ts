// What hits are and what can be hit (docs/combat.md §3).
import type { Vector3 } from 'three';

/**
 * What the next ground contact does: 'stick' stops the target dead and it stays down; 'bounce'
 * sends a hard enough fall back up, once.
 */
export type Landing = 'stick' | 'bounce';

export interface HitSpec {
  /** Percent added. */
  damage: number;
  /** m/s at 0 %. */
  baseKnockback: number;
  /** m/s per 100 %. */
  knockbackGrowth: number;
  /** Degrees above horizontal. */
  launchAngle: number;
  /** m/s; above zero it replaces the formula (yanks). */
  fixedLaunch?: number;
  /** Seconds added to hitstun. */
  stun?: number;
  landing?: Landing;
  /** For presentation. */
  effect?: 'electric';
  /** A colour for its hit sparks, instead of the usual. */
  sparkColor?: number;
}

/** What struck a piece of cover, for the ones that care. Read it at once: it is reused. */
export interface CoverHit {
  kind: string;
  readonly point: Vector3;
  readonly dir: Vector3;
}

export interface Tethered {
  point: Vector3;
  length: number;
  holdDrag: number;
}

/** A yank: fly straight at `point`, ignoring gravity, until there. */
export interface Reel {
  /** The holder moves this each tick. */
  readonly point: Vector3;
  speed: number;
  /** Upward speed and hitstun on arrival. */
  popUp: number;
  stun: number;
  /** Gives up after this long, if something is in the way. */
  timeLeft: number;
  /** Pinned at the point for this long after arriving, before the pop. */
  hold?: number;
  /** Set on arrival: hits still hurt but can't move it. Only the reel's owner frees it early. */
  pinned?: boolean;
  /** Pinned to a moving point: moved onto it every tick (stopping at walls). */
  follow?: boolean;
  /** The holder's velocity, for one that follows. */
  readonly velocity?: Readonly<Vector3>;
}

export interface CombatIdentity {
  readonly id: string;
  readonly teamId?: string;
}

export interface Combatant extends CombatIdentity {
  readonly displayName: string;
  /** Feet. */
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly radius: number;
  readonly height: number;
  /** 100 = standard. */
  readonly weight: number;
  readonly facingYaw: number;
  readonly colliderHandle?: number;
  readonly grounded: boolean;
  percent: number;
  /** Only enemies with a finite damage budget can be defeated. */
  readonly defeated?: boolean;
  /** Nothing gets through to it: a hit only calls `blocked`. */
  readonly shielded?: boolean;
  blocked?(at: Vector3): void;
  /** Too big to grab, carry or drag. */
  readonly immovable?: boolean;
  /** Set each tick by whoever holds it; null when free. */
  tether: Tethered | null;
  /** Set by whoever yanks it; any launch or reset clears it. */
  reel: Reel | null;
  launch(velocity: Vector3, hitstun: number, hitstop: number, effect?: string, landing?: Landing): void;
  /**
   * A sustained push (a wind): adds velocity and nothing else, with no damage, hitstun,
   * hitstop or event. It clears a reel, and leaves the ground only when `dv.y > 0`.
   */
  push(dv: Vector3): void;
}

export interface CombatHit {
  combatant: Combatant | null;
  distance: number;
  readonly point: Vector3;
}

export interface AimResult {
  readonly origin: Vector3;
  readonly dir: Vector3;
  readonly point: Vector3;
  distance: number;
  target: Combatant | null;
  collider: number | null;
}
