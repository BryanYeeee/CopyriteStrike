// J's RMB with the bat (§10): hold to keep twirling, let go for the leg kick and a full swing that
// launches everyone in it.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { BigFrame } from '../combo/bigs/Big';
import { bodyPoint, SHOULDER_HEIGHT, sweep } from '../combo/targeting';

const _hand = new Vector3();
const _at = new Vector3();
const _hits: Combatant[] = [];
/** The follow-through, for the animation only (s). */
const FOLLOW = 0.42;
const WATCH = 0.9;
/** Roughly how fast they fall (m/s²): it only tilts the bat. */
const FALL = 30;

export class HandBat {
  private phase: 'off' | 'twirl' | 'swing' | 'follow' = 'off';
  private time = 0;
  private grown = 0;
  /** Whoever it launched. */
  struck: Combatant | null = null;
  private readonly blow: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: 0xffe2a8 };

  get busy(): boolean { return this.phase !== 'off'; }
  /** It has hit: 2 needn't wait. */
  get landed(): boolean { return this.phase === 'follow'; }
  get power(): number { return this.phase === 'twirl' ? this.grown : 0; }

  begin(f: BigFrame): void {
    this.phase = 'twirl';
    this.time = this.grown = 0;
    this.struck = null;
    f.ctx.events.emit('ability:used', { ability: 'fnj.big', variant: 'twirl', duration: f.heavy.flurry.batMin / f.rate });
  }

  /** True on the tick it connects, or would have. */
  update(f: BigFrame, held: boolean): boolean {
    if (!this.busy) return false;
    const t = f.heavy.flurry;
    const { batLift, batSwing } = f.heavy.demon;
    this.time += f.dt;
    if (this.phase === 'twirl') {
      this.grown = t.batHold > 0 ? Math.min(1, this.time / t.batHold) : 1;
      if (held || this.time < t.batMin - 1e-9) return false;
      this.phase = 'swing';
      this.time = 0;
      const contact = batLift + batSwing, duration = contact + FOLLOW;
      this.meet(f, contact);
      f.ctx.events.emit('ability:used', {
        ability: 'fnj.big', variant: 'swing', x: _at.x, y: _at.y, z: _at.z, duration: duration / f.rate, charge: contact / duration,
      });
      return false;
    }
    if (this.phase === 'follow') {
      if (this.time < t.batFollow - 1e-9) return false;
      this.phase = 'off';
      const { struck } = this;
      if (struck) {
        const { x, y, z } = struck.position;
        f.ctx.events.emit('ability:used', { ability: 'fnj.watch', x, y, z, duration: WATCH });
      }
      return false;
    }
    if (this.time < batLift + batSwing - 1e-9) return false;
    this.phase = 'follow';
    this.time = 0;
    this.connect(f);
    return true;
  }

  /** `_at`: where the bat should pass, tilted up to meet someone in the air. */
  private meet(f: BigFrame, contact: number): void {
    const { ctx } = f;
    const { batReach, batArc } = f.heavy.flurry;
    _hand.copy(ctx.self.position).y += SHOULDER_HEIGHT;
    const c = sweep(ctx, _hand, f.forward as Vector3, batReach + 1, batArc, _hits)[0];
    _hits.length = 0;
    _at.copy(_hand).addScaledVector(f.forward, batReach);
    if (!c) return;
    const time = contact / f.rate;
    const feet = c.position.y + (c.grounded ? 0 : c.velocity.y * time - FALL / 2 * time * time);
    if (feet > ctx.self.position.y) _at.y += feet - ctx.self.position.y;
  }

  private connect(f: BigFrame): void {
    const { ctx } = f;
    const { blow } = this;
    const t = f.heavy.flurry;
    const power = MathUtils.lerp(1, t.batPower, this.grown);
    blow.damage = t.batDamage * power;
    blow.baseKnockback = t.batBase * power;
    blow.knockbackGrowth = t.batGrowth * power;
    blow.launchAngle = t.batAngle;
    _hand.copy(ctx.self.position).y += SHOULDER_HEIGHT;
    sweep(ctx, _hand, f.forward as Vector3, t.batReach, t.batArc, _hits);
    this.struck = _hits[0] ?? null;
    for (const c of _hits) ctx.combat.dealHit(c, blow, f.forward as Vector3, ctx.self.id, 'fnj.slug', bodyPoint(c, _hand.y, _at));
    _hits.length = 0;
  }

  /** `keep`: who it launched, for the snare that follows. */
  stop(): void { this.phase = 'off'; }
}
