import { Vector3 } from 'three';
import { areAllies } from '../../combat/CombatWorld';
import type { AbilityContext } from '../types';
import { applyBurn } from './elementProjectiles';
import type { AttackTuning, DefenseTuning } from './tuning';
import { ElementCurtain } from './vfx/elementCurtain';

export class ElementRing {
  private readonly curtain = new ElementCurtain();
  readonly view = this.curtain.mesh;
  readonly origin = new Vector3();
  remaining = 0;
  electric = false;
  private pulse = 0;
  private unlink?: () => void;

  constructor(private readonly tuning: DefenseTuning) {}

  cast(ctx: AbilityContext, electric: boolean): void {
    this.reset();
    this.origin.copy(ctx.self.position);
    this.remaining = this.tuning.ringDuration;
    this.electric = electric;
    this.unlink = ctx.combat.addSightBlocker(this.sightDistance);
  }

  tick(ctx: AbilityContext, dt: number, attack: AttackTuning): void {
    if (this.remaining <= 0) return;
    this.remaining -= dt;
    if (this.remaining <= 0) { this.reset(); return; }
    this.pulse -= dt;
    if (this.pulse > 0) return;
    const t = this.tuning;
    this.pulse += t.ringInterval;
    for (const enemy of ctx.combat.all) {
      if (enemy === ctx.self || areAllies(ctx.self, enemy)) continue;
      const y = enemy.position.y - this.origin.y;
      if (y >= t.ringHeight || y + enemy.height <= 0) continue;
      const d = Math.hypot(enemy.position.x - this.origin.x, enemy.position.z - this.origin.z);
      if (Math.abs(d - t.ringRadius) > t.ringWidth / 2 + enemy.radius) continue;
      ctx.combat.damagePercent(enemy, t.ringDamage, ctx.self.id, this.electric ? '4v4t4r.shockRing' : '4v4t4r.fireRing');
      if (!this.electric) applyBurn(ctx, attack, enemy);
    }
  }

  present(dt: number): void {
    if (this.remaining <= 0) return;
    const { ringRadius, ringHeight, ringWidth } = this.tuning;
    this.view.position.copy(this.origin);
    this.curtain.update(dt, this.remaining, ringRadius, ringWidth, ringHeight, this.electric);
  }

  reset(): void {
    this.remaining = this.pulse = 0;
    this.unlink?.();
    this.unlink = undefined;
    this.curtain.reset();
  }

  dispose(): void {
    this.reset();
    this.curtain.dispose();
  }

  private readonly sightDistance = (origin: Vector3, dir: Vector3, max: number): number => {
    const x = origin.x - this.origin.x;
    const y = origin.y - this.origin.y;
    const z = origin.z - this.origin.z;
    const { ringHeight, ringRadius, ringWidth } = this.tuning;
    const inner = Math.max(0, ringRadius - ringWidth / 2);
    const outer = ringRadius + ringWidth / 2;
    if (Math.abs(dir.y) < 1e-7 && (y < 0 || y > ringHeight)) return Infinity;
    const low = Math.abs(dir.y) < 1e-7 ? 0 : Math.max(0, Math.min(-y / dir.y, (ringHeight - y) / dir.y));
    const high = Math.abs(dir.y) < 1e-7 ? max : Math.min(max, Math.max(-y / dir.y, (ringHeight - y) / dir.y));
    if (low > high) return Infinity;
    const start = Math.hypot(x + dir.x * low, z + dir.z * low);
    if (start >= inner && start <= outer) return low;
    const a = dir.x ** 2 + dir.z ** 2;
    if (a < 1e-8) return Infinity;
    const radius = start < inner ? inner : outer;
    const halfB = x * dir.x + z * dir.z;
    const disc = halfB ** 2 - a * (x ** 2 + z ** 2 - radius ** 2);
    if (disc < 0) return Infinity;
    const root = (-halfB + (start < inner ? 1 : -1) * Math.sqrt(disc)) / a;
    return root >= low && root <= high ? root : Infinity;
  };
}
