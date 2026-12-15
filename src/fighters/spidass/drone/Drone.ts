// The drone's flight (docs/spidass-kit.md §8): a slow wander round a home point, or flown by
// whoever is webbed to it. Pure sim; it never teleports.
import { Vector3 } from 'three';
import type { SpiderDroneTuning } from './tuning';

const _target = new Vector3();
const _offset = new Vector3();

export class Drone {
  readonly home = new Vector3();
  private readonly velocity = new Vector3();
  /** Time spent wandering; it stops while the drone is flown, so it resumes without a jump. */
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

  /** Wander: toward the current point of the loop round home. */
  tick(dt: number): void {
    this.velocity.set(0, 0, 0);
    this.time += dt;
    _target.copy(this.home).add(this.offset(_offset)).sub(this.position);
    const distance = _target.length();
    const step = this.tuning.droneTravelSpeed * dt;
    if (distance > step) _target.multiplyScalar(step / distance);
    this.position.add(_target);
  }

  /** Flown: `move` is the horizontal wish (length 0..1), `climb` −1..1. */
  drive(move: Vector3, climb: number, dt: number): void {
    const t = this.tuning;
    _target.copy(move).multiplyScalar(t.droneDriveSpeed);
    _target.y = climb * t.droneClimbSpeed;
    _target.sub(this.velocity);
    const change = _target.length();
    const step = t.droneDriveAccel * dt;
    if (change > step) _target.multiplyScalar(step / change);
    this.velocity.add(_target);
    this.position.addScaledVector(this.velocity, dt);
    // Wherever it is left becomes where it wanders from.
    this.home.copy(this.position).sub(this.offset(_offset));
  }

  private offset(out: Vector3): Vector3 {
    const { droneWanderRadius: radius, droneWanderSpeed, droneBob } = this.tuning;
    const a = radius > 0 ? (droneWanderSpeed / radius) * this.time : 0;
    return out.set(radius * Math.sin(a), droneBob * Math.sin(1.7 * a), radius * Math.sin(0.6 * a));
  }
}
