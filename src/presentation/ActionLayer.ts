// One-shot animations over the movement pose: upper-body ones layer on it, full-body ones
// take it over. A new animation is one `ActionDef`. Presentation only.
import * as THREE from 'three';
import { blendPose, clearPose, createPose, UPPER_BODY, type Pose } from './pose';

export interface ActionDef {
  readonly mask: 'upper' | 'full';
  /** Seconds to take over and to give back. */
  readonly blendIn: number;
  readonly blendOut: number;
  /** The pose at progress `t` (0..1). */
  pose?(out: Pose, t: number): void;
  /** Turns the whole body; `dir` is horizontal, unit, in the body's space. Ends where it began. */
  spin?(out: THREE.Quaternion, t: number, dir: THREE.Vector3): void;
}

interface Slot {
  def: ActionDef | null;
  time: number;
  duration: number;
  readonly dir: THREE.Vector3;
}

const UP = new THREE.Vector3(0, 1, 0);
const _local = new THREE.Vector3();

export class ActionLayer {
  private readonly full = createSlot();
  private readonly upper = createSlot();
  private readonly scratch = createPose();

  /** `dir` is a horizontal world direction. Replaces whatever holds the same part of the body. */
  play(def: ActionDef, duration: number, dir?: { x: number; z: number }): void {
    const slot = def.mask === 'full' ? this.full : this.upper;
    slot.def = def;
    slot.time = 0;
    slot.duration = duration;
    slot.dir.set(dir?.x ?? 0, 0, dir?.z ?? -1);
  }

  stop(): void {
    this.full.def = this.upper.def = null;
  }

  /** Whether a full-body action is turning the figure. */
  get spinning(): boolean {
    return !!this.full.def?.spin;
  }

  /** Whether any action is using the figure. */
  get busy(): boolean {
    return !!(this.full.def || this.upper.def);
  }

  /** Writes the actions into `pose` and `spin`. */
  apply(pose: Pose, spin: THREE.Quaternion, facingYaw: number, dt: number): void {
    this.run(this.full, pose, spin, facingYaw, dt);
    this.run(this.upper, pose, spin, facingYaw, dt);
  }

  private run(
    slot: Slot, pose: Pose, spin: THREE.Quaternion, facingYaw: number, dt: number,
  ): void {
    const { def } = slot;
    if (!def) return;
    slot.time += dt;
    const t = Math.min(1, slot.time / slot.duration);
    const weight = Math.min(
      1, slot.time / Math.max(def.blendIn, 1e-3),
      (slot.duration - slot.time) / Math.max(def.blendOut, 1e-3),
    );
    if (def.pose && weight > 0) {
      clearPose(this.scratch);
      def.pose(this.scratch, t);
      blendPose(pose, this.scratch, weight, def.mask === 'upper' ? UPPER_BODY : undefined);
    }
    if (def.spin) def.spin(spin, t, _local.copy(slot.dir).applyAxisAngle(UP, -facingYaw));
    if (slot.time >= slot.duration) slot.def = null;
  }
}

function createSlot(): Slot {
  return { def: null, time: 0, duration: 1, dir: new THREE.Vector3(0, 0, -1) };
}
