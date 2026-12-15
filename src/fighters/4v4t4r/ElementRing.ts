import { CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { areAllies } from '../../combat/CombatWorld';
import type { AbilityContext } from '../types';
import { applyBurn } from './elementProjectiles';
import type { AttackTuning, DefenseTuning } from './tuning';

const geometry = () => new CylinderGeometry(1, 1, 1, 48, 1, true);

export class ElementRing {
  readonly view = new Mesh(geometry(), new MeshBasicMaterial({
    color: 0xfa4426, side: DoubleSide, transparent: true, opacity: 0.88, depthWrite: false,
  }));
  readonly origin = new Vector3();
  remaining = 0;
  electric = false;
  private pulse = 0;
  private unlink?: () => void;

  constructor(private readonly tuning: DefenseTuning) { this.view.visible = false; }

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

  present(): void {
    this.view.visible = this.remaining > 0;
    if (!this.view.visible) return;
    const { ringRadius, ringHeight } = this.tuning;
    this.view.position.copy(this.origin).y += ringHeight / 2;
    this.view.scale.set(ringRadius, ringHeight, ringRadius);
    this.view.material.color.setHex(this.electric ? 0x99c9ff : 0xff462d);
  }

  reset(): void {
    this.remaining = this.pulse = 0;
    this.unlink?.();
    this.unlink = undefined;
    this.view.visible = false;
  }

  dispose(): void {
    this.reset();
    this.view.geometry.dispose();
    this.view.material.dispose();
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
