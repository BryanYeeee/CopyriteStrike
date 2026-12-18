// Everything Surf Mode looks like on the board side (docs/characters/j-christ.md §10): the mount
// sequence, hover and weave, the four tricks, the dismount. Render only: it reads the motor
// snapshot and the ability's published phase, and never writes sim state.
import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../../../core/math';
import type { MotorSnapshot } from '../../../movement/types';
import type { JChristProps } from '../JChristProps';
import type { SurfPhase } from './SurfAbility';
import { HolyRing } from './HolyRing';
import {
  backflipLift, boardScaleFor, ringAllowed, trickFor, trickPose, TRICKS, type TrickKind, type TrickPose,
} from './surfTricks';
import type { SurfTuning } from './tuning';

/** What the ability tells the rider each frame. */
export interface SurfFeed {
  phase: SurfPhase;
  /** 0..1 through the mount. */
  mountProgress: number;
  /** Bumped on a respawn: the rider drops whatever it was doing. */
  resets: number;
}

type Mode = 'stowed' | 'mount' | 'riding' | 'dismount';

const BOARD_THICKNESS = 0.06;
/** Body turned to the board: he stands side-on (rad). */
export const STANCE_YAW = 1.4;
const BOARD_LAG = 14; // ~0.07 s settle
const smooth = (k: number) => k * k * (3 - 2 * k);
const part = (p: number, from: number, to: number) => clamp((p - from) / (to - from), 0, 1);

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _flat = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);
const _a = new THREE.Quaternion();
const _b = new THREE.Quaternion();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _deckAt = new THREE.Vector3();
const _trick: TrickPose = { pitch: 0, yaw: 0, roll: 0 };

export class SurfRider {
  mode: Mode = 'stowed';
  /** How high he stands above the ground (m), and how side-on he is (0..1). */
  lift = 0;
  stance = 0;
  /** The board's lean (rad), for his counter-lean. */
  roll = 0;
  private pitch = 0;
  /** Body lean along the ride (rad): forward on the toe edge, back on the heels. */
  lean = 0;
  private lastForward = 0;
  private yaw = 0;
  private hover = 0;
  private time = 0;
  private lastFacing: number | null = null;
  private seenResets = 0;
  private pulled = false;
  private dropped = false;
  private dismountTime = 0;
  private stowed = false;
  private trick: TrickKind | null = null;
  private trickTime = 0;
  private airIndex = 0;
  private readonly holy = new HolyRing();
  /** How high the deck is above the ground (m); `lift` adds a backflip's rise on top. */
  private deck = 0;
  /** Seconds into a backflip, or -1. */
  private flip = -1;

  constructor(private readonly props: JChristProps, private readonly t: SurfTuning) {}

  get riding(): boolean {
    return this.mode === 'riding' || this.mode === 'mount';
  }

  /**
   * A ground jump (kickflip, or a backflip when sprinting) or an air jump (the next trick) while on
   * the board. A backflip keeps the board level: only he turns.
   */
  jumped(air: boolean, backflip = false): void {
    if (this.mode !== 'riding') return;
    this.airIndex = air ? this.airIndex + 1 : 0;
    if (backflip && !air) {
      this.flip = 0;
      this.trick = null;
      return;
    }
    this.trick = trickFor(this.airIndex);
    this.trickTime = 0;
    if (this.trick === 'heavenly') this.ringAround();
  }

  landed(): void {
    this.airIndex = 0;
    this.flip = -1;
  }

  /** The holy ring, only around a board. */
  private ringAround(): void {
    if (ringAllowed(this.props.boardMorph ?? 0)) this.holy.trigger();
  }

  /** The trick the board is in, if any. */
  get currentTrick(): TrickKind | null {
    return this.trick;
  }

  update(snap: MotorSnapshot, frameDt: number, feed: SurfFeed, scene: THREE.Object3D | null): void {
    if (feed.resets !== this.seenResets) this.hardReset(feed);
    this.time += frameDt;
    this.advanceMode(feed);
    this.updateMount(feed);
    this.updateDismount(frameDt);

    const on = this.mode === 'riding' || (this.mode === 'mount' && this.dropped);
    const scale = boardScaleFor(this.props.boardMorph ?? 0, this.t.boardScale);
    const hoverGoal = on ? this.t.boardHover + BOARD_THICKNESS * scale : 0;
    const lifting = this.mode === 'mount' ? part(feed.mountProgress, 0.9, 1) : 1;
    this.hover = this.mode === 'mount'
      ? hoverGoal * smooth(lifting) : damp(this.hover, hoverGoal, 10, frameDt);
    const bob = on && this.mode === 'riding'
      ? Math.sin(this.time * Math.PI * 2 * this.t.boardBounceRate) * this.t.boardBounce *
        (snap.grounded ? 1 : 0.3)
      : 0;
    this.deck = this.hover + bob;
    if (this.flip >= 0) {
      this.flip += frameDt;
      if (this.flip >= this.t.backflipTime) this.flip = -1;
    }
    this.lift = this.deck + (this.flip >= 0 ? backflipLift(this.flip, this.t.backflipTime, this.t.backflipHeight) : 0);
    if (this.mode === 'stowed') this.lean = 0;
    this.stance = damp(this.stance, this.mode === 'riding' || this.mode === 'mount' ? 1 : 0, 8, frameDt);

    this.followHeading(snap, frameDt);
    if (this.trick) {
      this.trickTime += frameDt;
      if (this.trickTime >= TRICKS[this.trick].duration) this.trick = null;
    }
    if (on) this.placeBoard(snap, scale);
    this.holy.update(frameDt, _deckAt.copy(snap.position).setY(snap.position.y + this.deck), scene);
  }

  dispose(): void {
    this.holy.dispose();
  }

  private advanceMode(feed: SurfFeed): void {
    const on = feed.phase === 'riding' || feed.phase === 'ending';
    if (this.mode === 'stowed' && feed.phase === 'mounting') {
      this.mode = 'mount';
      this.pulled = this.dropped = false;
      this.props.boardMorph = 0;
    } else if (this.mode === 'mount' && on) {
      this.finishMount();
    } else if (this.mode === 'riding' && feed.phase === 'off') {
      this.mode = 'dismount';
      this.dismountTime = 0;
      this.stowed = false;
      this.props.crossToHand(this.t.crossReturnTime * 0.3);
      this.props.cross.content.rotation.set(0, 0, 0);
    } else if (this.mode === 'mount' && feed.phase === 'off') {
      this.hardReset(feed);
    }
  }

  /** The mount runs for the ability's whole mounting phase, keyed on its progress. */
  private updateMount(feed: SurfFeed): void {
    if (this.mode !== 'mount') return;
    const p = feed.mountProgress;
    const props = this.props;
    if (p >= 0.25 && !this.pulled) {
      this.pulled = true;
      props.crossToHand(0.12 * this.t.surfMountTime);
    }
    const flip = part(p, 0.4, 0.7);
    if (this.pulled && !this.dropped) {
      props.cross.content.rotation.x = Math.PI * 2 * smooth(flip);
      props.boardMorph = smooth(flip); // the cross becomes the board as it turns
    }
    if (p >= 0.7 && !this.dropped) {
      this.dropped = true;
      props.boardMorph = 1;
      props.cross.content.rotation.set(0, 0, 0);
      props.cross.free(0.2 * this.t.surfMountTime);
    }
  }

  private finishMount(): void {
    this.mode = 'riding';
    this.airIndex = 0;
    this.props.boardMorph = 1;
    this.ringAround(); // the board has touched down
    if (!this.pulled) this.props.crossToHand(0);
    if (!this.dropped) {
      this.props.cross.content.rotation.set(0, 0, 0);
      this.props.cross.free(0.1);
      this.dropped = true;
    }
  }

  /** Off the board: the cross morphs back in his hand, then swings over to his back. */
  private updateDismount(frameDt: number): void {
    if (this.mode !== 'dismount') return;
    const total = Math.max(0.05, this.t.crossReturnTime);
    this.dismountTime += frameDt;
    const k = this.dismountTime / total;
    this.props.boardMorph = 1 - smooth(clamp(k / 0.6, 0, 1)); // back into the cross
    if (k >= 0.6 && !this.stowed) {
      this.stowed = true;
      this.props.stowCross(total * 0.4);
    }
    if (k >= 1.05) {
      this.mode = 'stowed';
      this.props.boardMorph = null;
    }
  }

  private hardReset(feed: SurfFeed): void {
    this.seenResets = feed.resets;
    this.mode = 'stowed';
    this.lift = this.hover = this.stance = this.roll = this.pitch = 0;
    this.trick = null;
    this.flip = -1;
    this.holy.stop();
    this.props.cross.content.rotation.set(0, 0, 0);
    this.props.boardMorph = null;
    this.lastFacing = null;
  }

  /** The board's heading lags his facing, and rolls into turns and pitches with his climb. */
  private followHeading(snap: MotorSnapshot, frameDt: number): void {
    const turn = this.lastFacing === null || frameDt <= 0
      ? 0 : angleDelta(this.lastFacing, snap.facingYaw) / frameDt;
    this.lastFacing = snap.facingYaw;
    this.updateLean(snap, frameDt);
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const weave = THREE.MathUtils.degToRad(this.t.boardWeave);
    const rollGoal = clamp(turn * speed * 0.012, -weave, weave);
    this.roll = damp(this.roll, rollGoal, BOARD_LAG, frameDt);
    this.yaw += angleDelta(this.yaw, snap.facingYaw) * (1 - Math.exp(-BOARD_LAG * frameDt));
    const pitchGoal = clamp(snap.velocity.y * 0.018, -0.3, 0.3);
    this.pitch = damp(this.pitch, pitchGoal, BOARD_LAG, frameDt);
  }

  /**
   * Like a snowboard: toe heavy, leaning forward, as he drives ahead; heel heavy, leaning back,
   * as he brakes or slows.
   */
  private updateLean(snap: MotorSnapshot, frameDt: number): void {
    const forward = -snap.velocity.x * Math.sin(snap.facingYaw) - snap.velocity.z * Math.cos(snap.facingYaw);
    const accel = frameDt > 0 ? (forward - this.lastForward) / frameDt : 0;
    this.lastForward = forward;
    const drive = clamp(forward / 30, -1, 1) * 0.3;
    const goal = clamp(drive + clamp(accel, -60, 60) * 0.006, -0.45, 0.5);
    this.lean = damp(this.lean, this.mode === 'riding' ? goal : 0, 6, frameDt);
  }

  private placeBoard(snap: MotorSnapshot, scale: number): void {
    const rest = 1 - clamp(Math.hypot(snap.velocity.x, snap.velocity.z) / 3, 0, 1);
    const rock = Math.sin(this.time * 1.7 * Math.PI * 2) * THREE.MathUtils.degToRad(3) * rest;
    _pos.copy(snap.position);
    _pos.y += this.deck; // the board stays on the deck even while he flips above it
    let pitch = this.pitch;
    let roll = this.roll + rock;
    let yaw = 0;
    if (this.trick) {
      trickPose(this.trick, this.trickTime, _trick);
      pitch += _trick.pitch;
      roll += _trick.roll;
      yaw = _trick.yaw;
    }
    // Heading, then pitch (nose up), roll about the long axis, a trick's turn, lying flat.
    _quat.setFromAxisAngle(Y, this.yaw + yaw);
    _quat.multiply(_a.setFromAxisAngle(X, pitch));
    _quat.multiply(_b.setFromAxisAngle(Z, roll));
    _quat.multiply(_flat);
    this.props.cross.place(_pos, _quat, scale);
  }

}
