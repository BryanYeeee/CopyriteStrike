// What a yank or a leash does to a light enemy body. Shared by every enemy without a physics body.
import type { Vector3 } from 'three';
import type { Reel, Tethered } from '../types';

interface Held {
  readonly position: Vector3;
  readonly velocity: Vector3;
  reel: Reel | null;
  tether: Tethered | null;
}

/** Moves a reeled body toward its point, then pins it or pops it free. */
export function reelIn(body: Held, reel: Reel, dt: number): void {
  const { position: p, velocity: v } = body;
  reel.timeLeft -= dt;
  v.copy(reel.point).sub(p).multiplyScalar(1 / dt);
  if (!reel.follow) v.clampLength(0, reel.speed);
  p.addScaledVector(v, dt);
  if (!reel.follow && (reel.timeLeft <= 0 || p.distanceToSquared(reel.point) < 0.002)) {
    if ((reel.hold ?? 0) > 0) {
      reel.pinned = true;
      reel.hold! -= dt;
    } else {
      body.reel = null;
      v.set(0, reel.popUp, 0);
    }
  }
}

/** Keeps a tethered body on its line. Call after moving it. */
export function leash({ position, velocity, tether }: Held, dt: number): void {
  if (!tether) return;
  position.sub(tether.point).clampLength(0, tether.length).add(tether.point);
  velocity.multiplyScalar(Math.exp(-tether.holdDrag * dt));
}
