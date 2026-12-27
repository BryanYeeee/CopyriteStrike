// The end of a shot into the sky (§13): F coasts to the top, J opens over him as a parasol, they
// drift down, and he folds back to F's side.
import { MathUtils, Vector3 } from 'three';
import type { MovementIntents } from '../../../movement/intents';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../../physics/PhysicsWorld';
import { F_BODY, J_BODY, SIZE, slot } from '../duo/formation';
import type { LaunchTuning } from './tuning';

/** J's middle over F's (m). */
export const HANG = 2 * SIZE;
const HALF_F = F_BODY.standingHeight / 2;
/** J's middle under F's when both have their feet level (m). */
const LEVEL = HALF_F - J_BODY.standingHeight / 2;
export const OPEN_TIME = 0.25;
export const FOLD_TIME = 0.22;
/** How fast the drift takes up a new speed (1/s). */
const SETTLE = 7;
const STEER = 3.5;
const SKIN = 0.02;
/** Close enough to the floor to be standing on it (m), and level enough. */
const TOUCH = 0.08;
const FLAT = 0.6;
const DOWN = new Vector3(0, -1, 0);
const _dir = new Vector3();
const _left = new Vector3();
const _to = new Vector3();
const _hit = createHit();

export class Drift {
  phase: 'coast' | 'open' | 'fold' = 'coast';
  readonly velocity = new Vector3();
  private time = 0;
  /** Where J was, seen from F. */
  private readonly from = new Vector3();
  private loose = false;

  /** He goes on with a share of his speed. */
  start(velocity: Readonly<Vector3>, keep: number): void {
    this.velocity.copy(velocity).multiplyScalar(keep);
    this.phase = 'coast';
    this.time = 0;
  }

  /** At the top, or on hitting something on the way up. */
  get falling(): boolean { return this.phase === 'coast' && this.velocity.y <= 0; }

  open(f: Readonly<Vector3>, j: Readonly<Vector3>): void {
    this.phase = 'open';
    this.time = 0;
    this.from.subVectors(j, f);
  }

  /** `loose`: in the air, so they fall. */
  fold(f: Readonly<Vector3>, j: Readonly<Vector3>, loose: boolean): void {
    this.phase = 'fold';
    this.time = 0;
    this.loose = loose;
    this.from.subVectors(j, f);
  }

  get folded(): boolean { return this.phase === 'fold' && this.time >= FOLD_TIME - 1e-9; }

  /** Moves F's middle, sliding along whatever is in the way. */
  move(physics: PhysicsWorld, t: LaunchTuning, gravity: number, intents: MovementIntents, f: Vector3, dt: number): void {
    const { velocity: v } = this;
    this.time += dt;
    if (this.phase === 'open') {
      const { wishDir, wishMag } = intents;
      const steer = 1 - Math.exp(-STEER * dt);
      v.x += (wishDir.x * wishMag * t.driftSpeed - v.x) * steer;
      v.z += (wishDir.z * wishMag * t.driftSpeed - v.z) * steer;
      v.y += (-t.fallSpeed - v.y) * (1 - Math.exp(-SETTLE * dt));
    } else if (this.phase === 'coast' || this.loose) v.y -= gravity * dt;
    else v.set(0, 0, 0);
    _left.copy(v).multiplyScalar(dt);
    for (let i = 0; i < 3; i++) {
      const length = _left.length();
      if (length < 1e-6) return;
      _dir.copy(_left).divideScalar(length);
      if (!physics.castSphere(f, F_BODY.radius, _dir, length + SKIN, SOLIDS, _hit)) {
        f.add(_left);
        return;
      }
      const into = -_dir.dot(_hit.normal);
      // Rubbing along it would hold him there for good.
      if (into < 0.01) {
        f.addScaledVector(_hit.normal, SKIN);
        continue;
      }
      const gone = Math.max(0, _hit.distance - SKIN / into);
      f.addScaledVector(_dir, gone);
      _left.multiplyScalar(1 - Math.min(1, gone / length));
      _left.addScaledVector(_hit.normal, -Math.min(0, _left.dot(_hit.normal)));
      v.addScaledVector(_hit.normal, -Math.min(0, v.dot(_hit.normal)));
    }
  }

  /** F's feet are on something he can stand on; `f` is put right on it. */
  landed(physics: PhysicsWorld, f: Vector3): boolean {
    if (this.velocity.y > 0 || !physics.raycast(f, DOWN, HALF_F + TOUCH, SOLIDS, _hit) || _hit.normal.y < FLAT) return false;
    f.y += HALF_F - _hit.distance;
    return true;
  }

  /** J's middle: above F, or on the way there from the path, or down to his side. */
  place(f: Readonly<Vector3>, yaw: number, spacing: number, lane: number, out: Vector3): Vector3 {
    if (this.phase === 'open') _to.copy(f).y += HANG;
    else {
      slot(f, yaw, 1, spacing, lane, _to);
      _to.y -= LEVEL;
    }
    const share = MathUtils.smoothstep(this.time / (this.phase === 'open' ? OPEN_TIME : FOLD_TIME), 0, 1);
    return out.copy(f).add(this.from).lerp(_to, share);
  }
}
