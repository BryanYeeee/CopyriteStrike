// Where every part of the body is: the path behind the head, the ripple that runs down it, and what
// the neck and tail do on top. Shared by the sim and the view.
import { MathUtils, Vector3 } from 'three';
import { lerp } from '../../../core/math';
import { BODY, dipAt, FOOT, HEAD, radiusAt, RIDE, STALK, stalkRun, stalkUp } from './anatomy';
import { Trail } from './Trail';

const { smoothstep } = MathUtils;
/** The neck lifts over this much of the body (m). */
const NECK = 52;
/** The ripple: radians a metre. */
export const RIPPLE = (2 * Math.PI) / 72;
const _a = new Vector3(), _b = new Vector3(), _tail = new Vector3();

export interface Pose {
  /** Metres travelled. */
  travelled: number;
  /** How far the neck has reared up, 0–1. */
  rear: number;
  /** How far the ripple has run (rad), and how wide it is (m). */
  wave: number;
  ripple: number;
}
const KEYS = ['travelled', 'rear', 'wave', 'ripple'] as const;
const pose = (): Pose => ({ travelled: 0, rear: 0, wave: 0, ripple: 0 });

export class Spine {
  readonly trail = new Trail();
  readonly now = pose();
  readonly before = pose();
  /** Between the last two ticks, for the view. */
  readonly shown = pose();
  girth = 1;

  /** Call at the start of a tick. */
  remember(): void { Object.assign(this.before, this.now); }

  interpolate(alpha: number): Pose {
    for (const key of KEYS) this.shown[key] = lerp(this.before[key], this.now[key], alpha);
    return this.shown;
  }

  radius(back: number): number { return radiusAt(back) * this.girth; }

  /** The middle of the body `back` metres behind the head. */
  at(back: number, out: Vector3, p: Pose = this.now): Vector3 {
    const { trail, girth } = this;
    const u = Math.min(STALK, back - FOOT), standing = u > 0;
    const ground = standing ? FOOT + stalkRun(u) : back;
    trail.at(ground, out, p.travelled);
    const grown = smoothstep(out.y, -BODY, 2);
    // Not where he lies on top of himself.
    const dip = back > FOOT - 64 ? dipAt(back) * girth * grown * (1 - smoothstep(out.y, 0, 2)) : 0;
    out.y += this.radius(back) * RIDE - dip;
    if (standing) out.y += grown * stalkUp(u);
    if (back < NECK) out.y += grown * HEAD * girth * (0.3 + 1.05 * p.rear) * (1 - smoothstep(back, 0, NECK));
    const width = grown * p.ripple * smoothstep(back, 6, 64) * (1 - 0.7 * smoothstep(back, FOOT - 60, FOOT));
    // The stalk sways to its own, slower beat.
    const aside = width * Math.sin(back * RIPPLE - p.wave) + (standing ? grown * (u / STALK) ** 2 * 3 * Math.sin(p.wave * 0.6) : 0);
    if (!aside) return out;
    trail.at(ground - 2, _a, p.travelled);
    trail.at(ground + 2, _b, p.travelled);
    const dx = _a.x - _b.x, dz = _a.z - _b.z, length = Math.hypot(dx, dz) || 1;
    out.x += (dz / length) * aside;
    out.z -= (dx / length) * aside;
    return out;
  }

  /** Unit vector toward the head, `back` metres behind it. */
  heading(back: number, out: Vector3, p: Pose = this.now): Vector3 {
    const from = Math.max(0, back - 1.5);
    this.at(from, out, p);
    this.at(from + 3, _tail, p);
    return out.sub(_tail).normalize();
  }
}
