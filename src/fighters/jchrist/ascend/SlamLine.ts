// The slam line (docs/characters/j-christ.md §9.4): a travelling ground hit that runs straight
// ahead of the third stroke, follows the ground, hits each target once and stops at a wall.
// A fighter-local sim entity (like the book), not a pooled projectile: a projectile ends on its
// first hit, and this one runs on through everyone in its path.
import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import type { Combatant, HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import type { SwordTuning } from './swordTuning';

export const SLAM_LINE_ID = 'jchrist.slamLine';
/** How high above the ground the line's reach is centred (chest height). */
const CHEST = 1;
const PROBE_UP = 0.8;
/** A rise lower than this (m) is something to run up; higher is a wall. */
const STEP_HEIGHT = 0.7;
const PROBE_DOWN = 2.5;
const _from = new Vector3();
const _dir = new Vector3();
const _down = new Vector3(0, -1, 0);
const _hit = createHit();

export class SlamLine {
  active = false;
  /** Where it started and where its head is now (the ground), for the effect. */
  readonly origin = new Vector3();
  readonly head = new Vector3();
  /** Seconds since it ended, for fading the effect out. */
  sinceEnd = Infinity;
  travelled = 0;
  /** This line's length (m) and its damage multiplier: a bigger slam sends a longer, harder line. */
  length = 0;
  power = 1;
  private yaw = 0;
  private readonly struck = new Set<Combatant>();
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(private readonly ctx: AbilityContext, private readonly t: SwordTuning) {}

  /** `at` is the point on the ground the line starts from. */
  start(at: Vector3, yaw: number, already?: ReadonlySet<Combatant>, scale = 1): void {
    this.length = this.t.slamLineLength * scale;
    this.power = scale;
    this.active = true;
    this.origin.copy(at);
    this.head.copy(at);
    this.yaw = yaw;
    this.travelled = 0;
    this.sinceEnd = Infinity;
    this.struck.clear();
    already?.forEach((c) => this.struck.add(c));
    this.sweep(); // the start is a hit too
  }

  stop(): void {
    if (this.active) this.sinceEnd = 0;
    this.active = false;
  }

  reset(): void {
    this.active = false;
    this.sinceEnd = Infinity;
    this.struck.clear();
  }

  tick(dt: number): void {
    if (!this.active) {
      this.sinceEnd += dt;
      return;
    }
    const { t } = this;
    const step = Math.min(t.slamLineSpeed * dt, Math.max(0, this.length - this.travelled));
    _dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    // A wall ahead above step height stops it where it is.
    _from.copy(this.head).setY(this.head.y + STEP_HEIGHT);
    if (step > 0 && this.ctx.physics.raycast(_from, _dir, step + 0.2, SOLIDS, _hit)) {
      this.stop();
      return;
    }
    this.head.addScaledVector(_dir, step);
    this.travelled += step;
    // Follow the ground. Past a ledge there's none to follow, so it ends.
    _from.copy(this.head).setY(this.head.y + PROBE_UP);
    if (this.ctx.physics.raycast(_from, _down, PROBE_UP + PROBE_DOWN, SOLIDS, _hit)) {
      this.head.y = _from.y - _hit.distance;
    } else {
      this.stop();
      return;
    }
    this.sweep();
    if (this.travelled >= this.length) this.stop();
  }

  private sweep(): void {
    const { self, combat } = this.ctx;
    _from.copy(this.head).setY(this.head.y + CHEST);
    combat.forEachInRadius(_from, this.t.slamLineWidth / 2, self.id, this.contact);
  }

  private readonly contact = (target: Combatant): void => {
    const { self, combat } = this.ctx;
    if (areAllies(self, target) || this.struck.has(target)) return;
    this.struck.add(target);
    const { spec, t } = this;
    spec.damage = t.slamLineDamage * this.power;
    spec.baseKnockback = t.slamLineLaunch;
    spec.knockbackGrowth = 5;
    spec.launchAngle = 55;
    _dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    combat.dealHit(target, spec, _dir, self.id, SLAM_LINE_ID, this.head);
  };
}
