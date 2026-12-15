// The firing arm snaps to each shot, with a small kick back (docs/spidass-kit.md §11).
import { Vector3 } from 'three';
import type { ProceduralRig } from '../../presentation/ProceduralRig';
import type { AnimationTuning } from '../../presentation/tuning';
import type { Hand } from './hands';

const _shoulder = new Vector3();
const _dir = new Vector3();

export class ShotArms {
  private readonly left = { time: 0, target: new Vector3() };
  private readonly right = { time: 0, target: new Vector3() };

  fire(hand: Hand, x: number, y: number, z: number, hold: number): void {
    const arm = hand === 'L' ? this.left : this.right;
    arm.time = hold;
    arm.target.set(x, y, z);
  }

  /** Call after the rig's pose is applied. */
  update(rig: ProceduralRig, tuning: AnimationTuning, frameDt: number): void {
    this.apply(rig, 'L', this.left, tuning, frameDt);
    this.apply(rig, 'R', this.right, tuning, frameDt);
  }

  private apply(
    rig: ProceduralRig, side: Hand, arm: { time: number; target: Vector3 },
    tuning: AnimationTuning, frameDt: number,
  ): void {
    if (arm.time <= 0) return;
    const left = Math.min(1, arm.time / tuning.shotHoldTime);
    arm.time -= frameDt;
    rig.jointPosition(`upperArm${side}`, _shoulder);
    _dir.copy(arm.target).sub(_shoulder).normalize();
    // Full recoil on the shot, easing back to the line.
    _dir.y += tuning.shotRecoil * left * left;
    const weight = Math.min(1, left * 2);
    rig.aim(`upperArm${side}`, _dir, weight);
    rig.straighten(`foreArm${side}`, weight);
  }
}
