// Follow camera (docs/movement-system.md §11). Presentation only.
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { CameraTuning } from '../config/sections/camera';
import { angleDelta, clamp, damp, lerp, moveToward } from '../core/math';
import type { MotorSnapshot } from '../movement/types';
import { Layer } from '../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../physics/PhysicsWorld';

/** How long a tracked look is held past its turn (s). */
const BLOCKS_VIEW = Layer.WORLD | Layer.CREATURE;
const TRACK_HOLD = 0.15;
const MIN_DISTANCE = 0.6;
const MAX_DIP = 0.35;
const DIP_RECOVERY = 14;
/** How fast the pull-back follows the fighter's wish (about 0.6 s to settle). */
const SCALE_SHARPNESS = 5;
/** Probe used to keep the look point out of geometry (m). */
const PIVOT_RADIUS = 0.15;
const SELECT_FOV = 36;
const SELECT_ANGLE = Math.PI - 0.28;

const _target = new Vector3();
const _forward = new Vector3();
const _back = new Vector3();
const _look = new Vector3();
const _head = new Vector3();
const _toLook = new Vector3();

export interface FollowContext {
  /** Live: speed above this pulls the camera back and widens the view. */
  runSpeed(): number;
  /** Live: how long the pivot takes to drop to its low height. */
  transitionTime(): number;
  selectionHeight?(): number | undefined;
  height(profile: MotorSnapshot['profile']): number;
  /** The fighter's pull-back: 1 normally; a big body asks for more. Damped here. */
  scale(): number;
  /** Extra shoulder offset and lift in metres, before scale. Damped here. */
  shift?(): Readonly<CameraShift> | null;
}

export interface CameraShift {
  /** Takes the shoulder offset away, whatever it is tuned to. */
  centred?: boolean;
  shoulder: number;
  up: number;
}

export class ThirdPersonCamera {
  /** The aim ray stays on the gameplay camera throughout the selection orbit. */
  readonly aimPosition = new Vector3();
  private followFov: number;
  private readonly offset = new Vector3();
  private selectProgress = 0;
  private selectTurn = 0;
  private selectHeight = 0;
  private readonly shift: CameraShift = { shoulder: 0, up: 0 };
  yaw = 0;
  pitch = -0.15;
  private targetYaw = 0;
  private targetPitch = -0.15;
  private readonly pivot = new Vector3();
  /** The damped pull-back, multiplying the pivot heights and distances. */
  private scale = 1;
  private following = false;
  private distance = 0;
  private lowBlend = 0;
  private dip = 0;
  private shake = 0;
  private shakeLeft = 0;
  /** A move's look turn. */
  private readonly turn = {
    on: false, yaw: 0, pitch: 0, delay: 0, time: 0, age: 0, fromYaw: 0, fromPitch: 0,
    mouseYaw: 0, mousePitch: 0, at: null as Readonly<Vector3> | null, lift: 0,
  };
  private readonly hit = createHit();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly tuning: CameraTuning,
    private readonly physics: PhysicsQueries,
    private readonly follow: FollowContext,
  ) {
    this.followFov = camera.fov;
  }

  get selectionBlend(): number { return MathUtils.smoothstep(this.selectProgress, 0, 1); }

  /** During selection, keep the arena camera clear of walls without cropping the fighter. */
  get backdropOffset(): Vector3 | null {
    return this.selectProgress > 0 ? this.offset : null;
  }

  /** Look behind the player, instantly. For spawn and respawn. */
  reset(yaw: number): void {
    this.yaw = this.targetYaw = yaw;
    this.pitch = this.targetPitch = -0.15;
    this.following = false;
    this.dip = this.lowBlend = 0;
    this.shakeLeft = 0;
    this.turn.on = false;
    this.scale = this.follow.scale();
    this.shift.shoulder = this.shift.up = 0;
  }

  /**
   * Eases the look to `yaw` and `pitch` (radians), starting after `delay`, over `time`. With `at`
   * (a live point, raised by `lift`) it puts the crosshair on that instead, following it.
   * The mouse keeps adding on top.
   */
  lookTurn(
    yaw: number, pitch: number, delay: number, time: number, at?: Readonly<Vector3>, lift = 0,
  ): void {
    Object.assign(this.turn, {
      yaw, pitch, delay, time, at: at ?? null, lift, age: 0, on: true,
      fromYaw: this.targetYaw, fromPitch: this.targetPitch, mouseYaw: 0, mousePitch: 0,
    });
  }

  /** Runs every rendered frame, so look has the lowest possible latency. */
  applyLook(dx: number, dy: number, frameDt: number): void {
    const c = this.tuning;
    const sensitivity = MathUtils.degToRad(c.sensitivity);
    const yawStep = -dx * sensitivity;
    const pitchStep = -dy * sensitivity * (c.invertY ? -1 : 1);
    let yaw = this.targetYaw + yawStep;
    let pitch = this.targetPitch + pitchStep;
    const t = this.turn;
    if (t.on) {
      t.age += frameDt;
      t.mouseYaw += yawStep;
      t.mousePitch += pitchStep;
      const share = t.time > 0 ? (t.age - t.delay) / t.time : t.age >= t.delay ? 1 : 0;
      const done = MathUtils.smoothstep(share, 0, 1);
      if (t.at) this.lookAt(t.at, t.lift);
      yaw = t.fromYaw + angleDelta(t.fromYaw, t.yaw) * done + t.mouseYaw;
      pitch = t.fromPitch + (t.pitch - t.fromPitch) * done + t.mousePitch;
      // A tracked point is held a moment longer, while the pivot catches up with him.
      t.on = t.age < t.delay + t.time + (t.at ? TRACK_HOLD : 0);
    }
    this.targetYaw = yaw;
    this.targetPitch = clamp(
      pitch, MathUtils.degToRad(c.pitchMin), MathUtils.degToRad(c.pitchMax),
    );
    const keep = c.lookSmoothing > 0 ? Math.pow(c.lookSmoothing, frameDt * 60) : 0;
    this.yaw = lerp(this.targetYaw, this.yaw, keep);
    this.pitch = lerp(this.targetPitch, this.pitch, keep);
  }

  /** The look that puts the crosshair on `at`, allowing for the shoulder offset. */
  private lookAt(at: Readonly<Vector3>, lift: number): void {
    const x = at.x - this.pivot.x;
    const z = at.z - this.pivot.z;
    const flat = Math.hypot(x, z);
    const shoulder = (this.tuning.shoulderOffset + this.shift.shoulder) * this.scale;
    if (flat <= Math.abs(shoulder) + 0.1) return;
    this.turn.yaw = Math.atan2(-x, -z) + Math.asin(shoulder / flat);
    const along = Math.sqrt(flat * flat - shoulder * shoulder);
    this.turn.pitch = Math.atan2(at.y + lift - this.pivot.y - this.shift.up * this.scale, along);
  }

  land(impactSpeed: number): void {
    this.dip = Math.min(MAX_DIP, this.tuning.landingDip * impactSpeed);
  }

  /** A landed hit rattles the view, more for more damage. */
  hitShake(damage: number): void {
    const c = this.tuning;
    this.rattle(Math.min(c.hitShakeMax, c.hitShakePerDamage * damage));
  }

  /** Shakes the view by up to `size` (m), unless it is already shaking harder. */
  rattle(size: number): void {
    const c = this.tuning;
    const current = this.shake * (this.shakeLeft / c.hitShakeTime);
    if (size < current) return;
    this.shake = size;
    this.shakeLeft = c.hitShakeTime;
  }

  update(snap: MotorSnapshot, frameDt: number, selecting = false): void {
    const c = this.tuning;
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const excess = Math.max(0, speed - this.follow.runSpeed());

    this.scale = damp(this.scale, this.follow.scale(), SCALE_SHARPNESS, frameDt);
    const wanted = this.follow.shift?.();
    this.shift.shoulder = damp(this.shift.shoulder, wanted?.centred ? -c.shoulderOffset : wanted?.shoulder ?? 0, SCALE_SHARPNESS, frameDt);
    this.shift.up = damp(this.shift.up, wanted?.up ?? 0, SCALE_SHARPNESS, frameDt);
    const low = snap.profile === 'low' ? 1 : 0;
    const blendTime = this.follow.transitionTime();
    this.lowBlend = blendTime > 0 ? damp(this.lowBlend, low, 4 / blendTime, frameDt) : low;
    _target.copy(snap.position);
    _target.y += lerp(c.pivotHeight, c.lowPivotHeight, this.lowBlend) * this.scale;
    this.followTarget(_target, frameDt);

    const cos = Math.cos(this.pitch);
    _forward.set(-Math.sin(this.yaw) * cos, Math.sin(this.pitch), -Math.cos(this.yaw) * cos);
    _look.copy(this.pivot);
    const shoulder = (c.shoulderOffset + this.shift.shoulder) * this.scale;
    _look.x += Math.cos(this.yaw) * shoulder;
    _look.z -= Math.sin(this.yaw) * shoulder;
    _look.y += this.shift.up * this.scale;
    _look.y -= this.dip;
    this.dip = damp(this.dip, 0, DIP_RECOVERY, frameDt);
    this.keepOutOfWalls(snap);

    this.placeBehind(
      (c.distance + Math.min(c.maxExtraDistance, c.speedDistanceGain * excess)) * this.scale, frameDt,
    );
    const targetFov = Math.min(c.fovMax, c.fovBase + c.fovSpeedGain * excess);
    this.followFov = damp(this.followFov, targetFov, c.fovSharpness, frameDt);
    if (selecting || this.selectProgress > 0) {
      this.aimPosition.copy(this.camera.position);
      this.orbit(snap, frameDt, selecting);
    }
    if (!this.selectProgress) {
      this.setFov(this.followFov);
      this.applyShake(frameDt);
      this.aimPosition.copy(this.camera.position);
    } else {
      this.shakeLeft = 0;
    }
  }

  private applyShake(frameDt: number): void {
    if (this.shakeLeft <= 0) return;
    const size = this.shake * Math.min(1, this.shakeLeft / this.tuning.hitShakeTime);
    this.shakeLeft -= frameDt;
    this.camera.translateX((Math.random() * 2 - 1) * size);
    this.camera.translateY((Math.random() * 2 - 1) * size);
  }

  private followTarget(target: Vector3, frameDt: number): void {
    const c = this.tuning;
    const p = this.pivot;
    if (!this.following) {
      p.copy(target);
      this.following = true;
      this.distance = c.distance;
      return;
    }
    p.x = damp(p.x, target.x, c.followSharpnessH, frameDt);
    p.z = damp(p.z, target.z, c.followSharpnessH, frameDt);
    p.y = damp(p.y, target.y, c.followSharpnessV, frameDt);
    const lag = p.distanceTo(target);
    if (lag > c.maxLag) p.lerp(target, 1 - c.maxLag / lag);
  }

  /** Lag or the shoulder offset must not put the look point inside a wall or ceiling. */
  private keepOutOfWalls(snap: MotorSnapshot): void {
    _head.copy(snap.position);
    _head.y += this.follow.height(snap.profile) - PIVOT_RADIUS - 0.05;
    _toLook.copy(_look).sub(_head);
    const length = _toLook.length();
    if (length < 1e-3) return;
    _toLook.divideScalar(length);
    if (this.physics.castSphere(_head, PIVOT_RADIUS, _toLook, length, BLOCKS_VIEW, this.hit)) {
      _look.copy(_head).addScaledVector(_toLook, this.hit.distance);
    }
  }

  private placeBehind(wanted: number, frameDt: number): void {
    const c = this.tuning;
    _back.copy(_forward).negate();
    let clear = wanted;
    if (this.physics.castSphere(_look, c.collisionRadius, _back, wanted, BLOCKS_VIEW, this.hit)) {
      // Keep a little distance from the player, but never at the price of entering the wall.
      const padded = Math.max(MIN_DISTANCE, this.hit.distance - c.collisionPadding);
      clear = Math.min(this.hit.distance, padded);
    }
    // In at once, out gently.
    this.distance =
      clear < this.distance ? clear : damp(this.distance, clear, c.collisionRecoverSharpness, frameDt);
    this.camera.position.copy(_look).addScaledVector(_back, this.distance);
    this.camera.lookAt(_target.copy(_look).addScaledVector(_forward, 0.001));
  }

  private orbit(snap: MotorSnapshot, dt: number, selecting: boolean): void {
    const c = this.tuning;
    const groupHeight = this.follow.selectionHeight?.();
    const height = groupHeight ?? this.follow.height(snap.profile);
    if (!this.selectProgress) {
      this.selectTurn = 0;
      this.selectHeight = height;
    }
    // Unwrap against the previous turn so crossing +/-PI never reverses a swing.
    this.selectTurn += angleDelta(this.yaw + this.selectTurn, snap.facingYaw + SELECT_ANGLE);
    const step = c.selectTime > 0 ? dt / c.selectTime : 1;
    this.selectProgress = moveToward(this.selectProgress, selecting ? 1 : 0, step);
    if (!this.selectProgress) return;
    const t = this.selectionBlend;
    const yaw = this.yaw + this.selectTurn * t;
    const pitch = lerp(this.pitch, -0.04, t);
    const cos = Math.cos(pitch);
    _back.set(Math.sin(yaw) * cos, -Math.sin(pitch), Math.cos(yaw) * cos);

    // A switch can change height substantially on the first frame of the return trip.
    this.selectHeight = damp(this.selectHeight, height, SCALE_SHARPNESS, dt);
    const portrait = this.camera.aspect <= 1;
    _target.copy(snap.position);
    // In portrait the roster fills the lower part of the screen. Put the pair above it.
    const group = groupHeight !== undefined;
    const pivot = group ? (portrait ? 0.06 : 0.49) : 0.66;
    const framing = group ? (portrait ? 3.55 : Math.max(2.14, 2.65 / this.camera.aspect)) : (portrait ? 2.15 : 1.73);
    _target.y += this.selectHeight * pivot;
    _look.lerp(_target, t);
    const distance = lerp(this.distance, this.selectHeight * framing, t);
    this.offset.set(0, 0, 0);
    if (this.physics.castSphere(_look, c.collisionRadius, _back, distance, BLOCKS_VIEW, this.hit)) {
      this.offset.copy(_back).multiplyScalar(Math.max(0, this.hit.distance - c.collisionPadding) - distance);
    }
    this.camera.position.copy(_look).addScaledVector(_back, distance);
    this.camera.lookAt(_look.addScaledVector(_back, -0.001));
    this.setFov(lerp(this.followFov, SELECT_FOV, t));
    // Leave room on the right without pushing the orbit pivot into a nearby wall.
    const halfWidth = this.camera.aspect * Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    if (!portrait) this.camera.rotateY(-Math.atan((group ? 0.30 : 0.26) * halfWidth * t));
  }

  private setFov(fov: number): void {
    if (Math.abs(fov - this.camera.fov) < 1e-3) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
