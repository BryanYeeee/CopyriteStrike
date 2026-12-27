// What F's and J's bodies share: the stride, and one strike's timeline.
import { MathUtils, SkinnedMesh, Vector3, type MeshStandardMaterial } from 'three';
import { angleDelta, moveToward } from '../../../core/math';
import type { MotorSnapshot } from '../../../movement/types';
import { yawFromDirection } from '../../../movement/states/common';
import { addJoint, clearPose, createPose } from '../../../presentation/pose';
import { POSES, type PoseFn } from '../../../presentation/poses';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import type { AnimationTuning } from '../../../presentation/tuning';
import type { LegLengths } from './body';
import { jollyRun, sneak, type Bounce, type GaitTuning } from './gait';
import { bump } from './moves';

const _dir = new Vector3();
const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
/** Slower than this, the partner is standing (m/s). */
const STEP_SPEED = 0.6;
const CUE_TIME = 0.3;
/** Back to guard after the last strike of a run (s). */
const SETTLE = 0.2;
/** A longer pause than this between strikes starts from the right again (s). */
const MIRROR_GAP = 0.5;
/** How fast the body turns to face a strike, on top of its own turning (rad/s). */
const FACE_RATE = 7;
const CUE_NOD = 0.3;
const CUE_GLOW = 0.75;
/** A strike held back waits this far through, fully cocked. */
const COCKED = 0.5;

/** Where a strike is, sampled once per frame. */
export interface Stroke {
  /** Progress to contact, then from contact to the end. */
  up: number;
  down: number;
  /** Both in one: 0 start, 1 contact, 2 end. */
  q: number;
  /** How far the strike owns the body. */
  weight: number;
}

export abstract class Actor {
  readonly aim = new Vector3();
  sweeping = false;
  /** Every other strike of a run is mirrored: the other fist. */
  protected mirrored = false;
  /** Turns to this while it isn't striking. */
  protected watching: Readonly<Vector3> | null = null;
  /** Where the body faces before a strike turns it. */
  yaw = 0;
  /** Where it stands, before a hop or a step into the strike. */
  readonly feet = new Vector3();
  protected readonly pose = createPose();
  /** What the strike asks for, blended over `pose`. */
  protected readonly over = createPose();
  protected readonly input = { phase: 0, speed: 0, time: 0 };
  protected readonly stroke: Stroke = { up: 0, down: 1, q: 0, weight: 0 };
  /** On its feet and not going anywhere: the legs are free for the strike. */
  protected standing = false;
  protected rolling = false;
  /** What the legs are doing. */
  protected gaitName = 'idle';
  protected grounded = false;
  /** Set by `shape`, in metres; `squash` below 0 is flatter. */
  protected hop = 0;
  protected step = 0;
  protected squash = 0;
  /** Set by `shape`: the pose is followed closely, without easing. */
  protected keen = false;
  /** Set by `shape`: he hops in the air too. */
  protected airy = false;
  /** Their legs, for their own run and crouch; without them they move as anyone does. */
  protected readonly legs: LegLengths | null = null;
  jolly!: GaitTuning;
  private readonly bounce: Bounce = { hop: 0, squash: 0 };
  /** Of its usual size. */
  protected growth = 1;
  /** The rig's scale at rest. */
  readonly size: number;
  private preparing = 0;
  private loaded = false;
  private windup = 0;
  private recovery = 0;
  private time = Infinity;
  /** The strike's weight as it began. */
  private entry = 0;
  /** A swing at nobody: its aim turns and travels with the body. */
  private free = false;
  private localised = false;
  private readonly localAim = new Vector3();
  /** How far the strike has turned it (rad). */
  private faced = 0;
  private cue = 0;
  private readonly skins: MeshStandardMaterial[] = [];

  constructor(readonly rig: ProceduralRig, private readonly color: number) {
    this.size = rig.root.scale.x;
    rig.root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return;
      const material = o.material as MeshStandardMaterial;
      material.emissiveIntensity = 0;
      this.skins.push(material);
    });
    this.tint(color);
  }

  /** Something else of theirs that flashes with them. */
  protected flashes(material: MeshStandardMaterial): void {
    material.emissive.setHex(this.color);
    material.emissiveIntensity = 0;
    this.skins.push(material);
  }

  get attacking(): boolean {
    return this.preparing > 0 || this.time < this.windup + this.recovery;
  }

  get q(): number { return this.stroke.q; }

  /** A nod and a flash: you are this one now, or something big is coming. */
  takeLead(color = this.color): void {
    this.cue = CUE_TIME;
    this.tint(color);
  }

  private tint(color: number): void {
    for (const skin of this.skins) skin.emissive.setHex(color);
  }

  prepare(duration: number, cue?: string): void {
    this.begin(cue);
    this.preparing = duration;
    this.free = false;
  }

  /** `cue` names the move; one ending in `-free` is aimed at nobody. */
  start(duration: number, contact: number, x: number, y: number, z: number, cue?: string): void {
    const loaded = this.preparing > 0;
    this.begin(cue);
    this.loaded = loaded;
    this.free = !!cue?.endsWith('-free');
    this.localised = false;
    this.preparing = 0;
    this.windup = duration * contact;
    this.recovery = duration - this.windup;
    this.aim.set(x, y, z);
  }

  private begin(cue: string | undefined): void {
    this.mirrored = this.time < this.windup + this.recovery + MIRROR_GAP && !this.mirrored;
    this.entry = this.stroke.weight;
    this.loaded = false;
    this.time = 0;
    this.choose(cue);
  }

  stop(): void {
    this.cue = 0;
    this.preparing = 0;
    this.time = Infinity;
    this.stroke.weight = 0;
  }

  /** `speed`: how fast this body really covers ground. */
  update(snap: MotorSnapshot, dt: number, anim: AnimationTuning, yaw: number, speed: number): void {
    const { input, pose, rig, stroke, size } = this;
    const { root } = rig;
    const scampering = snap.pose === 'idle' && speed > STEP_SPEED;
    input.speed = speed;
    input.phase += 2 * Math.PI * input.speed * dt / (anim.strideLength * size);
    input.time += dt;
    clearPose(pose);
    const gait = scampering ? 'run' : snap.pose;
    const { bounce, legs } = this;
    bounce.hop = bounce.squash = 0;
    if (legs && (gait === 'run' || gait === 'sprint')) jollyRun(pose, input, legs, this.jolly, bounce);
    else if (legs && gait === 'crouch') sneak(pose, input, legs);
    else if (legs && gait === 'slide') {
      POSES.slide(pose, input);
      pose.drop *= (legs[0] + legs[1]) / 0.88;
    } else ((POSES as Record<string, PoseFn | undefined>)[gait] ?? POSES.idle)(pose, input);
    this.gaitName = gait;
    this.rolling = snap.pose === 'roll' || snap.pose === 'airRoll';
    this.standing = gait === 'idle' && snap.grounded;
    this.grounded = snap.grounded;
    rig.spin.setFromAxisAngle(X, this.rolling ? -2 * Math.PI * snap.stateProgress : 0);
    rig.tilt.identity();

    this.sample(dt);
    let face = 0;
    if (stroke.weight > 0 && !this.preparing) {
      if (this.free) this.carryAim(yaw);
      _dir.subVectors(this.aim, root.position);
      face = stroke.weight * angleDelta(yaw, yawFromDirection(_dir.x, _dir.z));
    }
    else if (this.watching) {
      _dir.subVectors(this.watching, root.position);
      face = angleDelta(yaw, yawFromDirection(_dir.x, _dir.z));
    }
    this.faced = moveToward(this.faced, face, FACE_RATE * dt);
    yaw += this.faced;
    root.rotation.y = yaw;
    this.hop = bounce.hop;
    this.squash = bounce.squash;
    this.step = 0;
    this.shape(stroke);
    this.feet.copy(root.position);
    if (snap.grounded || this.airy) root.position.y += this.hop;
    root.position.x -= Math.sin(yaw) * this.step;
    root.position.z -= Math.cos(yaw) * this.step;
    const scale = size * this.growth;
    root.scale.set(scale * (1 - 0.5 * this.squash), scale * (1 + this.squash), scale * (1 - 0.5 * this.squash));

    this.cue = Math.max(0, this.cue - dt);
    const cue = Math.sin(Math.PI * this.cue / CUE_TIME);
    if (this.cue) addJoint(pose, 'head', -CUE_NOD * cue);
    for (const skin of this.skins) skin.emissiveIntensity = CUE_GLOW * cue;
    const share = 1 - Math.exp(-(stroke.weight > 0 || this.keen ? 55 : anim.poseSharpness) * dt);
    rig.apply(pose, share, stroke.weight > 0 ? share : 1 - Math.exp(-20 * dt));
    this.finish(stroke, dt);
    if (snap.pose === 'roll') rig.settle();
  }

  private carryAim(yaw: number): void {
    const { position } = this.rig.root;
    if (!this.localised) this.localAim.subVectors(this.aim, position).applyAxisAngle(UP, -yaw);
    this.localised = true;
    this.aim.copy(this.localAim).applyAxisAngle(UP, yaw).add(position);
  }

  private sample(dt: number): void {
    this.time += dt;
    const { time, windup, recovery, stroke: s } = this;
    this.sweeping = false;
    if (this.preparing) {
      // Hold the cocked pose until the sim releases the strike.
      const load = MathUtils.smoothstep(time / this.preparing, 0, 1);
      s.up = s.down = 0;
      s.q = COCKED * load;
      s.weight = MathUtils.lerp(this.entry, 1, load);
      return;
    }
    const over = time - windup - recovery;
    if (!(over < SETTLE)) {
      s.up = s.q = s.weight = 0;
      s.down = 1;
      return;
    }
    s.up = Math.min(1, time / windup);
    s.down = MathUtils.clamp((time - windup) / recovery, 0, 1);
    s.q = s.down > 0 ? 1 + s.down : this.loaded ? COCKED + (1 - COCKED) * s.up : s.up;
    // Strikes run into each other; only the last one goes back to guard.
    s.weight = over > 0 ? 1 - MathUtils.smoothstep(over, 0, SETTLE)
      : this.loaded ? 1 : MathUtils.lerp(this.entry, 1, MathUtils.smoothstep(s.up, 0, 0.35));
    this.sweeping = over < 0 && s.q > 0.5 && s.q < 1.35;
  }

  /** A crouch while it is cocked. */
  protected static coil(q: number): number { return bump(q, -0.1, 0.45, 0.95); }

  /** The move the next strike uses. */
  protected abstract choose(cue: string | undefined): void;
  /** Lays the strike over the stride, before the rig eases to the pose. */
  protected abstract shape(stroke: Readonly<Stroke>): void;
  /** Adjusts the posed rig: aiming and stretching. */
  protected abstract finish(stroke: Readonly<Stroke>, dt: number): void;
}
