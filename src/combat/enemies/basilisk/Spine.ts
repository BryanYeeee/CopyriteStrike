// Where every part of the body is: the path behind the head, plus what the head and tail do on
// top of it. Shared by the sim and the view.
import { MathUtils, Vector3 } from 'three';
import { lerp } from '../../../core/math';
import { BODY, HEAD, LENGTH, radiusAt, RIDE } from './anatomy';
import { Trail } from './Trail';

const { smoothstep } = MathUtils;
/** The neck lifts over this much of the body (m), and the tail lashes over this much. */
const NECK = 52, WHIP = 74;
const _a = new Vector3(), _b = new Vector3();

export interface Pose {
  /** Metres travelled. */
  travelled: number;
  /** How far it has reared up, 0–1. */
  rear: number;
  /** Radians through the tail's swing. */
  lash: number;
}

export class Spine {
  readonly trail = new Trail();
  readonly now: Pose = { travelled: 0, rear: 0, lash: 0 };
  readonly before: Pose = { travelled: 0, rear: 0, lash: 0 };
  /** Between the last two ticks, for the view. */
  readonly shown: Pose = { travelled: 0, rear: 0, lash: 0 };
  girth = 1;

  /** Call at the start of a tick. */
  remember(): void { Object.assign(this.before, this.now); }

  interpolate(alpha: number): Pose {
    for (const key of ['travelled', 'rear', 'lash'] as const) this.shown[key] = lerp(this.before[key], this.now[key], alpha);
    return this.shown;
  }

  radius(back: number): number { return radiusAt(back) * this.girth; }

  /** The middle of the body `back` metres behind the head. */
  at(back: number, out: Vector3, pose: Pose = this.now): Vector3 {
    const { trail, girth } = this;
    trail.at(back, out, pose.travelled);
    const grown = smoothstep(out.y, -BODY, 2);
    out.y += this.radius(back) * RIDE;
    if (back < NECK) out.y += grown * HEAD * girth * (0.32 + 1.05 * pose.rear) * (1 - smoothstep(back, 0, NECK));
    const whip = smoothstep(back, LENGTH - WHIP, LENGTH);
    if (whip > 0) {
      trail.at(back - 1, _a, pose.travelled);
      trail.at(back + 1, _b, pose.travelled);
      const dx = _a.x - _b.x, dz = _a.z - _b.z, length = Math.hypot(dx, dz) || 1;
      const aside = grown * whip * whip * BODY * girth * 1.1 * Math.sin(pose.lash - (LENGTH - back) * 0.045 - 0.5);
      out.x += (-dz / length) * aside;
      out.z += (dx / length) * aside;
    }
    return out;
  }

  /** Unit vector toward the head, `back` metres behind it. */
  heading(back: number, out: Vector3, pose: Pose = this.now): Vector3 {
    this.at(Math.max(0, back - 1.5), out, pose);
    this.at(Math.max(0, back - 1.5) + 3, _tail, pose);
    return out.sub(_tail).normalize();
  }
}

const _tail = new Vector3();
