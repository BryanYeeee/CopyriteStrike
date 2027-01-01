// The one who isn't leading: a point with a yaw. No capsule, and it can't be hit.
import { MathUtils, Vector3 } from 'three';
import { damp, moveToward } from '../../../core/math';
import { BACK, FOOTING, SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import type { FormationTuning } from '../tuning';
import { fanAt, laneYaw, SIZE, slot } from './formation';

/** Clear of walls by this much more than the body, so a swap into this spot fits. */
const SKIN = 0.03;
/** Above the widest body's radius, or the cast would start in the floor. */
const PROBE_HEIGHT = 0.6 * SIZE;
/** Faster than the leader by this share when they outrun `catchUp`. */
const KEEP_UP = 1.2;
/** On a giant's back it looks for its footing from this far up, and this far down (m). */
const HIGH = 2.2, DEEP = 4.4;
/** A spot this far below or above the leader (m), or steeper than this, is off the edge: it tucks in closer. */
const DROP = 0.9, STEEP = 0.62;
/** How close it will tuck in, in shares of the way out, and how fast it moves between them (1/s). */
const TUCKS = [1, 0.7, 0.4, 0.15], TUCK_SPEED = 4;
/** How fast its feet settle onto the moving hide (1/s). */
const SETTLE = 22;
const DOWN = new Vector3(0, -1, 0);
const _slot = new Vector3();
const _origin = new Vector3();
const _dir = new Vector3();
const _hit = createHit();

export class PartnerBody {
  readonly position = new Vector3();
  yaw = 0;
  /** How level the ground under the partner is: its normal's y. */
  groundY = 1;
  private fan = 1;
  /** On a giant's back: how far out it stands, and how high above or below the leader. */
  private tuck = 1;
  private rise = 0;
  private riding = false;
  private placed = false;

  /** Takes a spot at once: the old leader's, on a swap. */
  place(position: Readonly<Vector3>, yaw: number): void {
    this.position.copy(position);
    this.yaw = yaw;
    this.fan = 1;
    this.placed = true;
  }

  /** The next update stands in the slot. */
  reset(): void {
    this.placed = false;
    this.fan = 1;
  }

  update(
    ctx: AbilityContext, yaw: number, side: number, radius: number, attacking: boolean, parallel: boolean,
    t: FormationTuning, dt: number,
  ): void {
    const feet = ctx.self.position;
    const { velocity } = ctx.motor.snapshot;
    const speed = Math.hypot(velocity.x, velocity.z);
    const lane = MathUtils.degToRad(t.laneAngle);
    const wanted = parallel ? 0 : attacking ? 1 : fanAt(speed);
    this.fan = t.fanTime > 0 ? moveToward(this.fan, wanted, dt / t.fanTime) : wanted;
    this.yaw = laneYaw(yaw, side, lane, this.fan);

    slot(feet, yaw, side, t.spacing, parallel ? 0 : lane, _slot); // parallel, they stand level
    const { position } = this;
    position.add(ctx.motor.carriedStep);
    const back = this.back(ctx, feet);
    if (back !== null) {
      this.mount(ctx, feet, back, dt);
    } else {
      this.riding = false;
      this.tuck = 1;
    }
    _dir.subVectors(_slot, position).setY(0);
    const gap = _dir.length();
    const step = Math.max(t.catchUp, speed * KEEP_UP) * dt;
    if (!this.placed || gap > t.leash || gap <= step) position.copy(_slot);
    else position.addScaledVector(_dir, step / gap);
    position.y = feet.y;
    this.placed = true;
    if (back === null) this.constrain(ctx, radius);
    else position.y += this.rise;
  }

  /** Where the giant's back is under the leader, or null if they aren't on one. */
  private back(ctx: AbilityContext, feet: Readonly<Vector3>): number | null {
    if (!ctx.motor.snapshot.grounded) return null;
    _origin.copy(feet).y += PROBE_HEIGHT;
    return ctx.physics.raycast(_origin, DOWN, PROBE_HEIGHT + 1, BACK, _hit) ? _origin.y - _hit.distance : null;
  }

  /** Shifts the slot to where there is a back to stand on, as level with the leader as it can. */
  private mount(ctx: AbilityContext, feet: Readonly<Vector3>, back: number, dt: number): void {
    let tuck = 0, rise = 0;
    this.groundY = 1;
    for (const share of TUCKS) {
      _origin.lerpVectors(feet, _slot, share).y += HIGH;
      if (!ctx.physics.raycast(_origin, DOWN, DEEP, BACK, _hit)) continue;
      const at = _origin.y - _hit.distance - back;
      if (Math.abs(at) > DROP || _hit.normal.y < STEEP) continue;
      tuck = share;
      rise = at;
      this.groundY = _hit.normal.y;
      break;
    }
    this.tuck = this.riding ? moveToward(this.tuck, tuck, TUCK_SPEED * dt) : tuck;
    this.rise = this.riding ? damp(this.rise, rise, SETTLE, dt) : rise;
    this.riding = true;
    _slot.lerpVectors(feet, _slot, this.tuck);
  }

  /** Stays on this side of walls, and stands on nearby slopes. */
  private constrain(ctx: AbilityContext, radius: number): void {
    const feet = ctx.self.position;
    const { position } = this;
    _origin.copy(feet).y += PROBE_HEIGHT;
    _dir.subVectors(position, feet);
    const distance = _dir.length();
    // Never wider than the leader, or a cast beside a wall would start inside it.
    const width = Math.min(radius, ctx.self.radius) + SKIN;
    if (distance > 0 && ctx.physics.castSphere(_origin, width, _dir.divideScalar(distance), distance, FOOTING, _hit)) {
      const short = Math.max(0, radius + SKIN - width);
      position.copy(feet).addScaledVector(_dir, Math.max(0, _hit.distance - 2 * short));
    }
    this.groundY = 1;
    if (!ctx.motor.snapshot.grounded) return;
    _origin.copy(position).y += PROBE_HEIGHT;
    if (ctx.physics.raycast(_origin, DOWN, PROBE_HEIGHT + 1, SOLIDS, _hit)) {
      position.y = _origin.y - _hit.distance;
      this.groundY = _hit.normal.y;
    }
  }
}
