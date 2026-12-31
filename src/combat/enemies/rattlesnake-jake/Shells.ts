// The tail gun's shells: big, slow enough to see coming, and they go off on whatever they meet.
// They pass through Jake himself. Sim only.
import { Vector3 } from 'three';
import { clamp } from '../../../core/math';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../../physics/PhysicsWorld';
import type { CombatWorld } from '../../CombatWorld';
import type { Combatant, CoverHit, HitSpec } from '../../types';
import type { RattlesnakeJakeTuning } from './tuning';

export const SHELLS = 8;
/** A shell's radius (m), and how long it flies at most (s). */
export const SHELL = 2.1;
const LIFETIME = 7;
/** A blast does this share of its damage at its very edge. */
const EDGE = 0.45;

export interface Shell {
  alive: boolean;
  age: number;
  readonly position: Vector3;
  readonly previous: Vector3;
  readonly velocity: Vector3;
}

const _way = new Vector3(), _at = new Vector3(), _dir = new Vector3(), _hit = createHit();

export class Shells {
  readonly all: readonly Shell[] = Array.from({ length: SHELLS }, () => ({
    alive: false, age: 0, position: new Vector3(), previous: new Vector3(), velocity: new Vector3(),
  }));
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 7, launchAngle: 46 };
  private readonly cover: CoverHit = { kind: 'jake.shell', point: new Vector3(), dir: new Vector3() };

  constructor(
    private readonly physics: PhysicsWorld, private readonly combat: CombatWorld, private readonly tuning: RattlesnakeJakeTuning,
    private readonly source: string, private readonly onBlast: (at: Vector3) => void,
  ) {}

  clear(): void { for (const shell of this.all) shell.alive = false; }

  fire(from: Vector3, way: Vector3, speed: number): void {
    const shell = this.all.find(({ alive }) => !alive);
    if (!shell) return;
    shell.alive = true;
    shell.age = 0;
    shell.position.copy(from);
    shell.previous.copy(from);
    shell.velocity.copy(way).multiplyScalar(speed);
  }

  tick(dt: number, victim: Combatant): void {
    for (const shell of this.all) if (shell.alive) this.fly(shell, dt, victim);
  }

  private fly(shell: Shell, dt: number, victim: Combatant): void {
    const { position, previous, velocity } = shell;
    shell.age += dt;
    previous.copy(position);
    const speed = velocity.length(), step = speed * dt;
    _way.copy(velocity).divideScalar(speed);
    const met = this.physics.raycast(position, _way, step + SHELL * 0.6, SOLIDS, _hit);
    const reach = met ? Math.max(0, _hit.distance - SHELL * 0.6) : step;
    // Where along this step it comes nearest to them.
    this.middle(victim, position);
    const along = clamp(_dir.subVectors(_at, position).dot(_way), 0, reach);
    _dir.copy(position).addScaledVector(_way, along);
    const struck = this.middle(victim, _dir).distanceTo(_dir) < SHELL + victim.radius;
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

  /** The point on the capsule's axis nearest to `from`, in `_at`. */
  private middle({ position: p, radius, height }: Combatant, from: Vector3): Vector3 {
    return _at.set(p.x, clamp(from.y, p.y + radius, p.y + height - radius), p.z);
  }

  private blast(shell: Shell, victim: Combatant): void {
    const { tuning, spec } = this, { position } = shell;
    shell.alive = false;
    this.onBlast(position);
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
