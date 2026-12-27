// J's RMB with the spiky ball (§10): hold to whirl it round him, growing; let go to throw it at the
// crosshair. It always springs back.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { BigFrame } from '../combo/bigs/Big';
import { bodyPoint, pick, reachTo, SHOULDER_HEIGHT } from '../combo/targeting';

const _hand = new Vector3();
const _way = new Vector3();
const _at = new Vector3();
const _wall = createHit();
const SPARK = 0xffcb39;
/** The ball itself (m), and what a quick flick is worth against a full spin. */
const RADIUS = 0.5;
const FLICK = 0.5;

export class BallSpin {
  private phase: 'off' | 'spin' | 'out' | 'back' = 'off';
  private time = 0;
  private left = 0;
  private grown = 0;
  private target: Combatant | null = null;
  /** Who the throw hit, for the tick it does. */
  struck: Combatant | null = null;
  private readonly ball = new Vector3();
  private readonly spot = new Vector3();
  private readonly whirl: HitSpec = { damage: 0, baseKnockback: 1, knockbackGrowth: 0, launchAngle: 10, sparkColor: SPARK };
  private readonly blow: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: SPARK };

  get busy(): boolean { return this.phase !== 'off'; }
  /** 0..1 while it spins. */
  get power(): number { return this.phase === 'spin' ? this.grown : 0; }

  begin(f: BigFrame): void {
    this.phase = 'spin';
    this.time = this.grown = 0;
    this.left = f.heavy.flurry.spinTick;
    f.ctx.events.emit('ability:used', { ability: 'fnj.big', variant: 'spin', duration: f.heavy.flurry.spinGrow / f.rate });
  }

  /** True on the tick the throw lands or turns back. */
  update(f: BigFrame, held: boolean): boolean {
    this.struck = null;
    if (!this.busy) return false;
    const t = f.heavy.flurry;
    this.time += f.dt;
    _hand.copy(f.ctx.self.position).y += SHOULDER_HEIGHT;
    if (this.phase === 'spin') {
      this.grown = t.spinGrow > 0 ? Math.min(1, this.time / t.spinGrow) : 1;
      this.left -= f.dt;
      if (this.left <= 1e-9) {
        this.left += t.spinTick;
        this.graze(f);
      }
      if (!held && this.time >= t.spinMin - 1e-9) this.fling(f);
      return false;
    }
    if (this.phase === 'back') {
      if (this.time >= this.ball.distanceTo(_hand) / t.throwSpeed - 1e-9) this.phase = 'off';
      return false;
    }
    return this.fly(f);
  }

  /** Everyone near him, by how big it has grown. */
  private graze(f: BigFrame): void {
    const { ctx } = f;
    const t = f.heavy.flurry;
    this.whirl.damage = t.spinDamage;
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _hand, t.spinRadius * MathUtils.lerp(FLICK, 1, this.grown)) === Infinity) continue;
      bodyPoint(c, _hand.y, _at);
      ctx.combat.dealHit(c, this.whirl, _way.subVectors(c.position, _hand).setY(0), ctx.self.id, 'fnj.spin', _at);
    }
  }

  private fling(f: BigFrame): void {
    const { ctx } = f;
    const t = f.heavy.flurry;
    this.phase = 'out';
    this.target = pick(ctx, _hand, t.throwRange, t.throwAssist);
    if (this.target) bodyPoint(this.target, _hand.y, this.spot);
    else {
      // Along the line from his hand to whatever the crosshair is on.
      _way.subVectors(ctx.aim.point, _hand);
      const length = Math.min(t.throwRange, _way.length());
      _way.normalize();
      const open = ctx.physics.raycast(_hand, _way, length, SOLIDS, _wall) ? _wall.distance : length;
      this.spot.copy(_hand).addScaledVector(_way, open);
    }
    this.ball.copy(_hand);
    const { x, y, z } = this.spot;
    ctx.events.emit('ability:used', {
      ability: 'fnj.ball', x, y, z, duration: 2 * this.spot.distanceTo(_hand) / t.throwSpeed / f.rate + 1e-3, charge: 0.5,
    });
  }

  private fly(f: BigFrame): boolean {
    const { ctx } = f;
    const t = f.heavy.flurry;
    if (this.target && ctx.combat.get(this.target.id) !== this.target) this.target = null;
    if (this.target) bodyPoint(this.target, _hand.y, this.spot);
    _way.subVectors(this.spot, this.ball);
    const gap = _way.length();
    const step = Math.min(gap, t.throwSpeed * f.dt);
    if (gap > 1e-6) _way.divideScalar(gap);
    this.struck = this.first(f, step);
    this.ball.addScaledVector(_way, step);
    if (!this.struck && step < gap) return false;
    if (this.struck) this.hit(f, this.struck);
    this.phase = 'back';
    this.time = 0;
    this.target = null;
    return true;
  }

  /** The nearest enemy the ball passes through this tick. */
  private first(f: BigFrame, step: number): Combatant | null {
    let nearest = Infinity;
    let found: Combatant | null = null;
    for (const c of f.ctx.combat.all) {
      if (reachTo(f.ctx, c, this.ball, step + RADIUS) === Infinity) continue;
      bodyPoint(c, this.ball.y, _at).sub(this.ball);
      const along = MathUtils.clamp(_at.dot(_way), 0, step);
      if (along >= nearest || _at.addScaledVector(_way, -along).length() > c.radius + RADIUS) continue;
      nearest = along;
      found = c;
    }
    return found;
  }

  private hit(f: BigFrame, c: Combatant): void {
    const { ctx } = f;
    const { blow } = this;
    const t = f.heavy.flurry;
    const power = MathUtils.lerp(FLICK, 1, this.grown);
    blow.damage = t.throwDamage * power;
    blow.baseKnockback = t.throwBase * power;
    blow.knockbackGrowth = t.throwGrowth * power;
    blow.launchAngle = t.throwAngle;
    ctx.combat.dealHit(c, blow, _way.setY(0).lengthSq() > 1e-6 ? _way : f.forward as Vector3, ctx.self.id, 'fnj.throw', bodyPoint(c, this.ball.y, _at));
  }

  stop(): void {
    this.phase = 'off';
    this.target = this.struck = null;
  }
}
