// RMB in Blue Form (§14): five arms, each catching the nearest enemy by itself and carrying them along.
import { Vector3 } from 'three';
import type { Combatant, Reel } from '../../../combat/types';
import type { AbilityContext, AbilityStatus } from '../../types';
import { Cooldown } from '../../Cooldown';
import { reachTo } from '../combo/targeting';
import { FIVE } from '../icons';
import { ARMS as MOST, MIDDLE, pulled, spotOf } from './spots';
import type { BlueTuning } from './tuning';

/** Left this far behind (m) by something in the way, they slip out. */
const SLIP = 5;
const _eye = new Vector3();
const _spot = new Vector3();
const _to = new Vector3();

interface Arm {
  target: Combatant | null;
  time: number;
  pull: number;
  readonly from: Vector3;
  readonly reel: Reel;
}

export class Arms {
  private readonly arms: Arm[] = Array.from({ length: MOST }, () => ({
    target: null, time: 0, pull: 0, from: new Vector3(),
    // Held still: letting go gives nobody back the speed they were caught at.
    reel: { point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: Infinity, velocity: new Vector3() },
  }));
  readonly cooldown = new Cooldown();
  /** They are out. */
  private out = false;
  /** Since the first catch (s). */
  private carried = 0;
  /** Spent: RMB has to be let go of first. */
  private spent = false;
  readonly state: AbilityStatus = { label: 'Arms', icon: FIVE, active: false, cooldown: 0, hold: true };

  get count(): number {
    let n = 0;
    for (const arm of this.arms) if (arm.target) n++;
    return n;
  }

  holds(c: Combatant): boolean {
    for (const arm of this.arms) if (arm.target === c) return true;
    return false;
  }

  update(ctx: AbilityContext, t: BlueTuning, held: boolean, dt: number): void {
    this.cooldown.tick(dt);
    if (!held) this.spent = false;
    if (!held || this.spent || !this.cooldown.ready) this.drop(ctx, t);
    else {
      if (!this.out) this.show(ctx, 'out');
      this.out = true;
      this.carry(ctx, t.size, dt);
      this.reach(ctx, t);
      this.carried = this.count ? this.carried + dt : 0;
      if (this.carried >= t.armHold - 1e-9) {
        this.spent = true;
        this.drop(ctx, t);
      }
    }
    this.state.active = this.out;
    this.state.cooldown = this.cooldown.share;
  }

  private carry(ctx: AbilityContext, size: number, dt: number): void {
    for (let i = 0; i < MOST; i++) {
      const arm = this.arms[i]!, { target, reel } = arm;
      if (!target) continue;
      // Reset, gone, taken by someone else, or caught behind something.
      if (target.reel !== reel || ctx.combat.get(target.id) !== target || target.position.distanceTo(reel.point) > SLIP) {
        this.free(arm);
        this.show(ctx, `free${i}`);
        continue;
      }
      arm.time += dt;
      this.hang(ctx, arm, i, size);
    }
  }

  /** Each free arm takes whoever is nearest, from the side they are on. */
  private reach(ctx: AbilityContext, t: BlueTuning): void {
    const most = Math.min(MOST, t.armCount);
    _eye.copy(ctx.self.position).y += MIDDLE;
    while (this.count < most) {
      let best: Combatant | null = null, nearest = t.armRange;
      for (const c of ctx.combat.all) {
        if (c.reel) continue;
        const far = reachTo(ctx, c, _eye, t.armRange);
        if (far >= nearest) continue;
        best = c;
        nearest = far;
      }
      if (!best) return;
      this.grab(ctx, t, best);
    }
  }

  private grab(ctx: AbilityContext, t: BlueTuning, c: Combatant): void {
    _to.copy(c.position).y += c.height / 2;
    let index = 0, nearest = Infinity;
    for (let i = 0; i < MOST; i++) {
      if (this.arms[i]!.target) continue;
      const far = spotOf(i, ctx.self.position, t.size, _spot).distanceTo(_to);
      if (far >= nearest) continue;
      nearest = far;
      index = i;
    }
    const arm = this.arms[index]!;
    arm.target = c;
    arm.time = 0;
    arm.pull = Math.max(1e-3, nearest / t.pullSpeed);
    arm.from.copy(_to);
    arm.reel.follow = arm.reel.pinned = true;
    this.hang(ctx, arm, index, t.size);
    c.tether = null;
    c.reel = arm.reel;
    ctx.events.emit('ability:used', {
      ability: 'fnj.arms', variant: `grab${index}`, x: _to.x, y: _to.y, z: _to.z, duration: arm.pull, radius: c.radius,
    });
  }

  private hang(ctx: AbilityContext, arm: Arm, i: number, size: number): void {
    const { point } = arm.reel;
    pulled(arm.from, spotOf(i, ctx.self.position, size, _spot), arm.time / arm.pull, point);
    point.y -= arm.target!.height / 2;
  }

  private free(arm: Arm): void {
    if (arm.target?.reel === arm.reel) arm.target.reel = null;
    arm.target = null;
  }

  /** Everyone goes, and the arms with them. No cooldown if they caught nobody. */
  drop(ctx: AbilityContext, t: BlueTuning): void {
    if (!this.out) return;
    if (this.count) this.cooldown.start(t.armCooldown);
    this.reset();
    this.show(ctx, 'in');
  }

  reset(): void {
    for (const arm of this.arms) this.free(arm);
    this.out = this.state.active = false;
    this.carried = 0;
  }

  private show(ctx: AbilityContext, variant: string): void {
    const { x, y, z } = ctx.self.position;
    ctx.events.emit('ability:used', { ability: 'fnj.arms', variant, x, y, z });
  }
}
