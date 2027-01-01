// What the tail gun fires: shells that fly straight and, once he is enraged, rockets that home in on
// the player until they are near. They go off on whatever they meet, but pass through Jake himself.
// Sim only.
import { MathUtils, Vector3 } from 'three';
import { clamp } from '../../../core/math';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../../physics/PhysicsWorld';
import type { CombatWorld } from '../../CombatWorld';
import type { Combatant, CoverHit, HitSpec } from '../../types';
import type { RattlesnakeJakeTuning } from './tuning';

export const SHELLS = 8;
/** How long one flies at most, and how long it can home (s). */
const LIFETIME = 9, CHASE = 6;
/** A rocket climbs away from the gun for this long before it turns (s). */
const CLIMB = 0.3;
/** It only lets go once it is this nearly on course (rad). Near them, or this far off course, it turns harder. */
const AIMED = 0.12, ASTRAY = 0.9, TIGHT = 2.4;
/** A blast does this share of its damage at its very edge. */
const EDGE = 0.45;

export interface Shell {
  alive: boolean;
  age: number;
  /** A rocket, not a shell. */
  homing: boolean;
  /** A rocket that has stopped steering. */
  loose: boolean;
  readonly position: Vector3;
  readonly previous: Vector3;
  readonly velocity: Vector3;
}

const _way = new Vector3(), _at = new Vector3(), _dir = new Vector3(), _hit = createHit();

export class Shells {
  readonly all: readonly Shell[] = Array.from({ length: SHELLS }, () => ({
    alive: false, age: 0, homing: false, loose: false, position: new Vector3(), previous: new Vector3(), velocity: new Vector3(),
  }));
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 7, launchAngle: 46 };
  private readonly cover: CoverHit = { kind: 'jake.shell', point: new Vector3(), dir: new Vector3() };

  constructor(
    private readonly physics: PhysicsWorld, private readonly combat: CombatWorld, private readonly tuning: RattlesnakeJakeTuning,
    private readonly source: string, private readonly onBlast: (at: Vector3, homing: boolean) => void,
    private readonly onLoose: (at: Vector3) => void,
  ) {}

  /** A shell's radius (m). */
  get size(): number { return this.tuning.shellSize; }

  clear(): void { for (const shell of this.all) shell.alive = false; }

  fire(from: Vector3, way: Vector3, homing: boolean): void {
    const shell = this.all.find(({ alive }) => !alive);
    if (!shell) return;
    shell.alive = true;
    shell.age = 0;
    shell.homing = homing;
    shell.loose = false;
    shell.position.copy(from);
    shell.previous.copy(from);
    shell.velocity.copy(way).multiplyScalar(homing ? this.tuning.homingSpeed : this.tuning.shellSpeed);
  }

  tick(dt: number, victim: Combatant): void {
    for (const shell of this.all) if (shell.alive) this.fly(shell, dt, victim);
  }

  private fly(shell: Shell, dt: number, victim: Combatant): void {
    const { position, previous, velocity } = shell, size = this.tuning.shellSize;
    shell.age += dt;
    if (shell.homing && !shell.loose) this.steer(shell, dt, victim);
    previous.copy(position);
    const speed = velocity.length(), step = speed * dt;
    _way.copy(velocity).divideScalar(speed);
    const met = this.physics.raycast(position, _way, step + size * 0.6, SOLIDS, _hit);
    const reach = met ? Math.max(0, _hit.distance - size * 0.6) : step;
    // Where along this step it comes nearest to them.
    this.middle(victim, position);
    const along = clamp(_dir.subVectors(_at, position).dot(_way), 0, reach);
    _dir.copy(position).addScaledVector(_way, along);
    const struck = this.middle(victim, _dir).distanceTo(_dir) < size + victim.radius;
    position.addScaledVector(_way, struck ? along : reach);
    if (!met && !struck && position.y > 0 && shell.age < LIFETIME) return;
    if (met && !struck && _hit.collider !== null) {
      this.cover.point.copy(position);
      this.cover.dir.copy(_way);
      this.combat.damageCover(_hit.collider, this.tuning.shellDamage, this.cover);
    }
    position.y = Math.max(0.2, position.y);
    this.blast(shell, victim);
  }

  /** Turns a rocket toward them, until it is close enough that they can step aside. */
  private steer(shell: Shell, dt: number, victim: Combatant): void {
    const { position, velocity } = shell, t = this.tuning;
    _dir.subVectors(this.middle(victim, position), position);
    const gap = _dir.length(), near = gap < t.homingStop, ahead = (t.homingLead * gap) / t.homingSpeed;
    _dir.x += victim.velocity.x * ahead;
    _dir.z += victim.velocity.z * ahead;
    _way.copy(velocity).normalize();
    const off = _way.angleTo(_dir);
    if ((near && off < AIMED) || shell.age > CHASE) {
      shell.loose = true;
      this.onLoose(position);
      return;
    }
    if (shell.age < CLIMB) return;
    if (off < 1e-4) return;
    const turn = t.homingTurn * (near || off > ASTRAY ? TIGHT : 1) * MathUtils.DEG2RAD * dt;
    velocity.copy(_way.lerp(_dir.normalize(), Math.min(1, turn / off)).normalize()).multiplyScalar(t.homingSpeed);
  }

  /** The point on the capsule's axis nearest to `from`, in `_at`. */
  private middle({ position: p, radius, height }: Combatant, from: Vector3): Vector3 {
    return _at.set(p.x, clamp(from.y, p.y + radius, p.y + height - radius), p.z);
  }

  private blast(shell: Shell, victim: Combatant): void {
    const { tuning, spec } = this, { position } = shell;
    shell.alive = false;
    this.onBlast(position, shell.homing);
    const gap = Math.max(0, this.middle(victim, position).distanceTo(position) - victim.radius);
    if (gap >= tuning.blastRadius) return;
    const force = 1 - (1 - EDGE) * (gap / tuning.blastRadius);
    spec.damage = tuning.shellDamage * force;
    spec.baseKnockback = tuning.shellKnockback * force;
    _dir.subVectors(_at, position).setY(0);
    if (_dir.lengthSq() < 0.05) _dir.copy(shell.velocity).setY(0);
    this.combat.dealHit(victim, spec, _dir.normalize(), this.source, 'jake.shell', _at);
  }
}
