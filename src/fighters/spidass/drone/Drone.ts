// The drone's flight: to a home above where it was called, then a slow wander round it
// (docs/spidass-kit.md §8). Pure sim; it never teleports.
import { Vector3 } from 'three';
import type { SpiderDroneTuning } from './tuning';

const _target = new Vector3();

export class Drone {
  readonly home = new Vector3();
  /** Time spent wandering; it stops while the drone is held, so it resumes without a jump. */
  private time = 0;

  constructor(
    /** The anchor's own position, moved in place. */
    readonly position: Vector3,
    private readonly tuning: SpiderDroneTuning,
  ) {}

  /** Sets the home above `feet`. */
  call(feet: Vector3): void {
    this.home.copy(feet).y += this.tuning.droneHeight;
  }

  tick(dt: number): void {
    const t = this.tuning;
    this.time += dt;
    const radius = t.droneWanderRadius;
    const w = radius > 0 ? t.droneWanderSpeed / radius : 0;
    const a = w * this.time;
    _target.set(
      radius * Math.sin(a), t.droneBob * Math.sin(1.7 * a), radius * Math.sin(0.6 * a),
    ).add(this.home).sub(this.position);
    const distance = _target.length();
    const step = t.droneTravelSpeed * dt;
    if (distance > step) _target.multiplyScalar(step / distance);
    this.position.add(_target);
  }
}
