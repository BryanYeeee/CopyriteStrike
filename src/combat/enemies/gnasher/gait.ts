// Where a Gnasher's four feet are. The stride advances by the ground it really covers, and a foot
// on the ground keeps its world position until it lifts, so feet can't slide. Render only, pure.
import { clamp, lerp } from '../../../core/math';

/** Hind left, hind right, fore right, fore left: +1 is the body's left. */
export const SIDES = [1, -1, -1, 1] as const;
/** When each foot lands in the stride: a rotary gallop on all fours, a walk upright. */
const GALLOP = [0, 0.13, 0.5, 0.64];
const WALK = [0, 0.5, 0.5, 0];
/** Furthest a foot travels under its hip or shoulder while planted (m). */
export const REACH = 0.94;
/** A planted foot this far from under its hip steps, even standing still (m). */
const STRETCHED = 0.62;
/** Stepping on the spot, in strides per second. */
const SHUFFLE = 1.9;

export interface Foot {
  x: number;
  y: number;
  z: number;
  planted: boolean;
  /** 0..1 through its swing; 0 while planted. */
  swing: number;
}

/** Ground covered per stride at a speed (m). */
export function strideLength(speed: number): number {
  return Math.min(4.9, 0.85 + 0.205 * speed);
}

/** The share of the stride each foot spends on the ground. */
export function dutyFactor(speed: number): number {
  return Math.min(0.6, REACH / strideLength(speed));
}

/** How far forward of the body's centre the hips and shoulders are (m). */
export function mount(limb: number, upright: number): number {
  return limb < 2 ? lerp(-0.34, -0.08, upright) : lerp(0.26, 0.12, upright);
}

export class Gait {
  phase = 0;
  readonly feet: Foot[] = SIDES.map(() => ({ x: 0, y: 0, z: 0, planted: true, swing: 0 }));
  private readonly error = SIDES.map(() => ({ x: 0, z: 0 }));
  private readonly before = [0, 0, 0, 0];
  private lastX = 0;
  private lastZ = 0;
  private dirX = 0;
  private dirZ = 1;

  /** Stands it still at a point. */
  reset(x: number, z: number, yaw: number, phase: number): void {
    this.phase = phase;
    this.lastX = x;
    this.lastZ = z;
    for (let i = 0; i < 4; i++) {
      const foot = this.feet[i];
      this.under(i, x, z, yaw, 0, foot);
      foot.y = foot.swing = 0;
      foot.planted = true;
      this.before[i] = 0;
    }
  }

  /** Picks up in mid-stride at `phase`, running along `yaw`, as if it had been running all along. */
  resume(x: number, z: number, yaw: number, speed: number, upright: number, phase: number): void {
    this.phase = phase;
    this.lastX = x;
    this.lastZ = z;
    this.dirX = -Math.sin(yaw);
    this.dirZ = -Math.cos(yaw);
    const stride = strideLength(speed), duty = dutyFactor(speed);
    const reach = duty * stride * clamp(speed, 0, 1);
    for (let i = 0; i < 4; i++) {
      const foot = this.feet[i];
      const cycle = phase + lerp(GALLOP[i], WALK[i], upright);
      const t = this.before[i] = cycle - Math.floor(cycle);
      this.under(i, x, z, yaw, upright, foot);
      const ahead = reach * (t < duty ? 0.5 - t / duty : -0.5);
      foot.x += this.dirX * ahead;
      foot.z += this.dirZ * ahead;
      foot.y = foot.swing = 0;
      foot.planted = t < duty;
      this.error[i].x = this.error[i].z = 0;
    }
    this.advance(x, z, yaw, speed, upright, 0); // places the feet in the air
  }

  /**
   * Moves on to where the body is now. `speed` is the body's own (m/s), which shapes the stride;
   * only the distance covered since the last call turns it over.
   */
  advance(x: number, z: number, yaw: number, speed: number, upright: number, dt: number): void {
    const mx = x - this.lastX, mz = z - this.lastZ;
    const moved = Math.hypot(mx, mz);
    this.lastX = x;
    this.lastZ = z;
    if (moved > 1e-5) {
      this.dirX = mx / moved;
      this.dirZ = mz / moved;
    }
    const stride = strideLength(speed), duty = dutyFactor(speed);
    const sweep = duty * stride;
    let step = moved / stride;
    if (speed < 1.2 && this.unsettled(x, z, yaw, upright)) step = Math.max(step, SHUFFLE * dt);
    this.phase += step;
    const reach = sweep * clamp(speed, 0, 1);
    for (let i = 0; i < 4; i++) {
      const foot = this.feet[i], error = this.error[i];
      const cycle = this.phase + lerp(GALLOP[i], WALK[i], upright);
      const t = cycle - Math.floor(cycle);
      const wrapped = t < this.before[i] || step >= 1;
      this.before[i] = t;
      if (t < duty) {
        if (!foot.planted) {
          if (wrapped) {
            // It landed part-way through this frame: where the body was then, a half-sweep ahead.
            this.under(i, x, z, yaw, upright, foot);
            const ahead = reach / 2 - (speed > 0.3 ? t * stride : 0);
            foot.x += this.dirX * ahead;
            foot.z += this.dirZ * ahead;
          }
          foot.y = foot.swing = 0;
          foot.planted = true;
        }
        continue;
      }
      const s = (t - duty) / (1 - duty);
      const fromX = foot.x, fromZ = foot.z;
      this.under(i, x, z, yaw, upright, foot);
      if (foot.planted) {
        // Lifting off: remember how far it is from the ideal path, and lose that by the landing.
        foot.planted = false;
        error.x = fromX - (foot.x - this.dirX * (reach / 2));
        error.z = fromZ - (foot.z - this.dirZ * (reach / 2));
      }
      const ease = s * s * (3 - 2 * s);
      const along = reach * (ease - 0.5);
      foot.x += this.dirX * along + error.x * (1 - ease);
      foot.z += this.dirZ * along + error.z * (1 - ease);
      foot.y = Math.sin(Math.PI * s) * (0.13 + Math.min(0.26, speed * 0.02));
      foot.swing = s;
    }
  }

  private unsettled(x: number, z: number, yaw: number, upright: number): boolean {
    for (let i = 0; i < 4; i++) {
      const foot = this.feet[i];
      if (!foot.planted) return true;
      if (upright > 0.5 && i > 1) continue; // its hands are off the ground
      this.under(i, x, z, yaw, upright, _spot);
      if (Math.hypot(foot.x - _spot.x, foot.z - _spot.z) > STRETCHED * 0.5) return true;
    }
    return false;
  }

  /** The ground beneath a limb's hip or shoulder. */
  private under(limb: number, x: number, z: number, yaw: number, upright: number, out: { x: number; z: number }): void {
    const ahead = mount(limb, upright);
    const side = SIDES[limb] * (limb < 2 ? 0.17 : 0.25);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    // Forward is (-sin, -cos); the body's left is (-cos, sin).
    out.x = x - sin * ahead - cos * side;
    out.z = z - cos * ahead + sin * side;
  }
}

const _spot = { x: 0, z: 0 };
