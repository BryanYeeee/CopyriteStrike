// Drawing the windmill and the air spin: which part of the cycle he is in, and the rig's circle and
// roll (docs/characters/j-christ.md §7.1). Presentation only: it reads the sim's angle.
import * as THREE from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import type { MotorSnapshot } from '../../../movement/types';
import type { BreakdanceTuning } from './tuning';
import { cycleOf, windmillAttitude } from './windmillPoses';

const TAU = Math.PI * 2;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _attitude = new THREE.Quaternion();
/** How quickly the lean eases in and out (1/s). */
const EASE = 14;

export class WindmillView {
  /** Dancing now (windmill, getting up, or the air spin). */
  on = false;
  /** In the T-pose spin. */
  air = false;
  /** Through the windmill cycle, 0..1. */
  cycle = 0;
  private angle = 0;
  private fromSim: number | null = null;
  private lean = 0;

  constructor(private readonly tuning: BreakdanceTuning) {}

  /** The sim's spin angle for this frame. Remote presenters never get one and use time instead. */
  set(angle: number): void {
    this.fromSim = angle;
  }

  /** Before the pose is chosen. */
  begin(snap: MotorSnapshot): void {
    this.air = snap.pose === 'jchrist.breakdanceAir';
    this.on = this.air || snap.pose === 'jchrist.breakdance' || snap.pose === 'jchrist.breakdanceUp';
    const rate = this.air ? this.tuning.airSpinRate : this.tuning.windmillRate;
    this.angle = this.fromSim ?? snap.timeInState * rate * TAU;
    this.fromSim = null;
    this.cycle = cycleOf(this.angle);
  }

  /** After the pose: the legs' circle (tilt) and the roll about the spine (spin). */
  finish(rig: ProceduralRig, snap: MotorSnapshot, frameDt: number): void {
    if (!this.on) {
      this.lean = 0;
      return;
    }
    const getting = snap.pose === 'jchrist.breakdanceUp';
    const unwind = getting ? 1 - snap.stateProgress : 1;
    // The circle: the same angle the pages leave by; getting up eases it out.
    const turn = getting ? ((this.angle + Math.PI) % TAU) - Math.PI : this.angle;
    rig.tilt.setFromAxisAngle(Y_AXIS, turn * unwind);
    // The roll: upright in the air, the full windmill on the floor.
    const target = this.air ? 0 : unwind;
    this.lean += (target - this.lean) * (1 - Math.exp(-EASE * frameDt));
    rig.spin.copy(windmillAttitude(this.cycle, this.lean, _attitude));
  }
}
