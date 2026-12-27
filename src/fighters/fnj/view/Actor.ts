// What F's and J's bodies share: the stride, and one strike's timeline.
import { MathUtils, SkinnedMesh, Vector3, type MeshStandardMaterial } from 'three';
import { angleDelta } from '../../../core/math';
import type { MotorSnapshot } from '../../../movement/types';
import { yawFromDirection } from '../../../movement/states/common';
import { addJoint, clearPose, createPose } from '../../../presentation/pose';
import { legs, POSES, type PoseFn } from '../../../presentation/poses';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import type { AnimationTuning } from '../../../presentation/tuning';

const _dir = new Vector3();
const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
/** Slower than this, the partner is standing (m/s). */
const STEP_SPEED = 0.6;
const CUE_TIME = 0.3;
/** A longer pause than this between strikes starts from the right again (s). */
const MIRROR_GAP = 0.5;
const CUE_NOD = 0.3;
const CUE_GLOW = 0.55;

/** Where a strike is, sampled once per frame. */
export interface Stroke {
  /** Progress to contact, then from contact to the end. */
  up: number;
  down: number;
  /** The cocked pose of a prepared strike. */
  load: number;
  /** How far the strike owns the body. */
  weight: number;
  swing: number;
}

export abstract class Actor {
  readonly aim = new Vector3();
  sweeping = false;
  /** Every other strike of a run is mirrored: a backhand, or the other fist. */
  protected mirrored = false;
  /** How oversized this strike's fist is. */
  protected heft = 1;
  /** Where the body faces before a strike turns it. */
  yaw = 0;
  protected readonly pose = createPose();
  private readonly input = { phase: 0, speed: 0, time: 0 };
  private readonly stroke: Stroke = { up: 0, down: 1, load: 0, weight: 0, swing: 0 };
  private preparing = 0;
  private loaded = false;
  private windup = 0;
  private recovery = 0;
  private time = Infinity;
  /** A swing at nobody: its aim turns and travels with the body. */
  private free = false;
  private localised = false;
  private readonly localAim = new Vector3();
  private cue = 0;
  private readonly skins: MeshStandardMaterial[] = [];

  /** `crouch`: how far the cocked pose sinks (m). */
  constructor(readonly rig: ProceduralRig, private readonly crouch: number, color: number) {
    rig.root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return;
      const material = o.material as MeshStandardMaterial;
      material.emissive.setHex(color);
      material.emissiveIntensity = 0;
      this.skins.push(material);
    });
  }

  get attacking(): boolean {
    return this.preparing > 0 || this.time < this.windup + this.recovery;
  }

  /** A nod and a flash: you are this one now. */
  takeLead(): void { this.cue = CUE_TIME; }

  prepare(duration: number): void {
    this.time = 0;
    this.preparing = duration;
  }

  start(duration: number, contact: number, x: number, y: number, z: number, free = false, heft = 1): void {
    this.heft = heft;
    this.mirrored = this.time < this.windup + this.recovery + MIRROR_GAP && !this.mirrored;
    this.free = free;
    this.localised = false;
    this.time = 0;
    this.loaded = this.preparing > 0;
    this.preparing = 0;
    this.windup = duration * contact;
    this.recovery = duration - this.windup;
    this.aim.set(x, y, z);
  }

  stop(): void {
    this.cue = 0;
    this.preparing = 0;
    this.time = Infinity;
  }

  /** `speed`: how fast this body really covers ground. */
  update(snap: MotorSnapshot, dt: number, anim: AnimationTuning, yaw: number, speed: number): void {
    const { input, pose, rig, stroke } = this;
    const scampering = snap.pose === 'idle' && speed > STEP_SPEED;
    input.speed = speed;
    input.phase += 2 * Math.PI * input.speed * dt / (anim.strideLength * rig.root.scale.x);
    input.time += dt;
    clearPose(pose);
    const gait = scampering ? 'run' : snap.pose;
    ((POSES as Record<string, PoseFn | undefined>)[gait] ?? POSES.idle)(pose, input);
    const roll = snap.pose === 'roll' || snap.pose === 'airRoll';
    rig.spin.setFromAxisAngle(X, roll ? -2 * Math.PI * snap.stateProgress : 0);

    const attacking = this.sample(dt);
    if (attacking && this.free) this.carryAim(yaw);
    if (attacking) {
      _dir.subVectors(this.aim, rig.root.position);
      const turn = MathUtils.smoothstep(stroke.up, 0, 0.48) * (1 - MathUtils.smoothstep(stroke.down, 0.35, 1));
      yaw += turn * angleDelta(yaw, yawFromDirection(_dir.x, _dir.z));
    }
    rig.root.rotation.y = yaw;
    this.shape(stroke, attacking, roll);
    this.cue = Math.max(0, this.cue - dt);
    const cue = Math.sin(Math.PI * this.cue / CUE_TIME);
    if (this.cue) addJoint(pose, 'head', -CUE_NOD * cue);
    for (const skin of this.skins) skin.emissiveIntensity = CUE_GLOW * cue;
    if (stroke.load && gait === 'idle') {
      const bend = 0.46 * stroke.load;
      legs(pose, bend, -2 * bend, bend, -2 * bend, true, 0.1);
      pose.drop = this.crouch * stroke.load ** 2;
    }
    rig.apply(pose, 1 - Math.exp(-(attacking ? 55 : anim.poseSharpness) * dt), 1 - Math.exp(-20 * dt));
    this.finish(stroke);
    if (snap.pose === 'roll') rig.settle();
  }

  private carryAim(yaw: number): void {
    const { position } = this.rig.root;
    if (!this.localised) this.localAim.subVectors(this.aim, position).applyAxisAngle(UP, -yaw);
    this.localised = true;
    this.aim.copy(this.localAim).applyAxisAngle(UP, yaw).add(position);
  }

  private sample(dt: number): boolean {
    this.time += dt;
    const attacking = !this.preparing && this.time < this.windup + this.recovery;
    const s = this.stroke;
    s.up = attacking ? Math.min(1, this.time / this.windup) : 0;
    s.down = attacking ? Math.max(0, (this.time - this.windup) / this.recovery) : 1;
    // Hold the cocked pose until the sim releases the strike. Aim and reach are
    // sampled on release so moving targets can still be tracked during the draw.
    s.load = this.preparing ? MathUtils.smoothstep(this.time / this.preparing, 0, 1)
      : attacking && this.loaded ? 1 - MathUtils.smoothstep(s.up, 0, 0.8) : 0;
    const fade = 1 - MathUtils.smoothstep(s.down, 0.35, 1);
    s.weight = attacking ? (this.loaded ? 1 : MathUtils.smoothstep(s.up, 0, 0.48)) * fade : s.load;
    s.swing = MathUtils.smoothstep(s.up + s.down * 2, 0.48, 1.52);
    this.sweeping = attacking && s.up > 0.5 && s.down < 0.3;
    return attacking;
  }

  /** Lays the strike over the stride, before the rig eases to the pose. */
  protected abstract shape(stroke: Readonly<Stroke>, attacking: boolean, rolling: boolean): void;
  /** Adjusts the posed rig: aiming and stretching. */
  protected finish(_stroke: Readonly<Stroke>): void {}
}
