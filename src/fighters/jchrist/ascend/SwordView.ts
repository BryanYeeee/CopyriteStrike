import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../../../core/math';
import type { GameEvents } from '../../../core/events';
import { addJoint, type Pose } from '../../../presentation/pose';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import type { JChristProps } from '../JChristProps';
import { SlamLineFx, type SlamLineView } from '../vfx/SlamLineFx';
import { SlamImpactFx } from '../vfx/SlamImpactFx';
import { SpinCloud } from '../vfx/SpinCloud';
import { SwordOrbs } from '../vfx/SwordOrbs';
import { CHOP_ID, DRAW_TIME, SWORD_ID } from './HolySword';
import { ORBS_ID } from './SwordCharge';
import {
  brace, CARRY, CHARGE, GUARD, sampleSwing, SLAM_DIVE, SLAM_KNEEL, SPIN, overTheTop, SwordPose, THROW,
} from './swordSwing';
import type { ThrownView } from './ThrownSword';
import { SLAM_IMPACT_ID } from './slamImpact';
import { heavyPhase, heft, type Heft } from './swordHeft';
import { SwordTrail } from './SwordTrail';
import type { SwordTuning } from './swordTuning';
import type { AscendTuning } from './tuning';

const STOW_TIME = 0.5;
const _back = new THREE.Vector3();
const _side = new THREE.Vector3();
const _backRotation = new THREE.Quaternion();
const _raised = new THREE.Quaternion();
const _grip = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _roll = new THREE.Quaternion();
const _blade = new THREE.Quaternion();
const _angles = new THREE.Euler();
const _axis = new THREE.Vector3();
const _chest = new THREE.Quaternion();
const _left = new THREE.Vector3();
const _right = new THREE.Vector3();
const _line = new THREE.Vector3();
const _arm = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _toHand = new THREE.Vector3();

const PALM = 0.125;
/** How long the strike's one arc takes when the dive lasts; it hurries on landing. */
const STRIKE_SWING_TIME = 0.5;
const FLIP_ROLL = Math.PI / 4;
const FLIP_AXIS = new THREE.Vector3(-1, 0, 0); // a front flip turns about the left-pointing axis
const UP = new THREE.Vector3(0, 1, 0);
const _yawQ = new THREE.Quaternion();
const _spinQ = new THREE.Quaternion();
const _wobbleQ = new THREE.Quaternion();
const _mid = new THREE.Vector3();
const _spinAxis = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _turned = new THREE.Vector3();

// Keep both hand targets within arm's reach as the shoulders rotate into the cut.
function constrainGrip(rig: ProceduralRig, side: 'L' | 'R'): void {
  rig.jointPosition(`upperArm${side}`, _shoulder);
  _toHand.copy(_grip).addScaledVector(_axis, side === 'R' ? PALM : -PALM).sub(_shoulder);
  const reach = 0.67 * rig.root.scale.x;
  const distance = _toHand.length();
  if (distance > reach) _grip.addScaledVector(_toHand, reach / distance - 1);
}

function smooth(k: number): number {
  const x = clamp(k, 0, 1);
  return x * x * (3 - 2 * x);
}

// Elbows bend down and out. The two segments run shoulder to elbow, then elbow to palm.
function grip(rig: ProceduralRig, side: 'L' | 'R', weight: number): void {
  const sign = side === 'R' ? 1 : -1;
  const upper = 0.32 * rig.root.scale.x;
  const lower = 0.36 * rig.root.scale.x;
  rig.jointPosition(`upperArm${side}`, _shoulder);
  _toHand.copy(_grip).addScaledVector(_axis, sign * PALM).sub(_shoulder);
  const d = clamp(_toHand.length(), 0.06, upper + lower);
  const along = (d * d + upper * upper - lower * lower) / (2 * d);
  _arm.copy(_toHand).normalize();
  _pole.set(sign, -1, 0.4).applyQuaternion(_chest);
  _pole.addScaledVector(_arm, -_pole.dot(_arm)).normalize();
  _arm.multiplyScalar(along).addScaledVector(_pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
  rig.aim(`upperArm${side}`, _arm, weight);
  rig.aim(`foreArm${side}`, _toHand.sub(_arm), weight);
  rig.straighten(`hand${side}`, weight);
}

export class SwordView {
  private readonly trail = new SwordTrail();
  private readonly lastGrip = new THREE.Vector3();
  private readonly lastBlade = new THREE.Quaternion();
  private drawn = false;
  private returning = false;
  private resets = 0;
  private spinning = false;
  private turn = 0;
  private age = 0;
  private stroke = 0;
  private elapsed = 0;
  private duration = 1;
  private cutting = false;
  private readonly current = new SwordPose();
  private readonly start = new SwordPose();
  private recovery = 0;
  private spinWeight = 0;
  private carryW = 0;
  private holdW = 0;
  private blend = 0;
  private slam: 'hang' | 'dive' | 'kneel' | null = null;
  private strike = false;
  private swingW = 0;
  private swingU = 0;
  /** Seconds until the strike lands. */
  private eta = 0;
  private diveW = 0;
  private kneelW = 0;
  private throwW = 0;
  private thrown: ThrownView | null = null;
  private windup = false;
  private readonly impactFx = new SlamImpactFx();
  private readonly cloud = new SpinCloud();
  private readonly feet = new THREE.Vector3();
  private cloudW = 0;
  private readonly weight: Heft = { pitch: 0, drop: 0, bend: 0 };
  private chargeW = 0;
  private charging = false;
  private airCharge = 0;
  private readonly orbs = new SwordOrbs();
  private readonly lineFx = new SlamLineFx();
  private line: SlamLineView | null = null;
  private lineSpeed = 30;
  private orbsMounted = false;

  constructor(
    private readonly props: JChristProps,
    private readonly tuning: AscendTuning,
    private readonly look: SwordTuning,
  ) {}

  /** From the sim each frame: the overhead charge pose, how full it is, and the orbs. */
  setCharge(charging: boolean, airCharge: number, orbs: boolean): void {
    this.charging = charging;
    this.airCharge = airCharge;
    if (orbs !== this.orbs.wanted) this.orbs.set(orbs);
  }

  setThrown(view: ThrownView, windup: boolean): void {
    this.thrown = view;
    this.windup = windup;
  }

  setSlamPhase(phase: 'hang' | 'dive' | 'kneel' | null, strike = false, eta = 0): void {
    this.slam = phase;
    this.eta = eta;
    this.strike = strike;
  }

  setLine(line: SlamLineView, speed: number): void {
    this.line = line;
    this.lineSpeed = speed;
  }

  onMove({ ability, variant, duration, x, y, z, radius, charge }: GameEvents['ability:used']): void {
    if (ability === SLAM_IMPACT_ID) {
      // The 1 slam has the column of light; the LMB strike is the ground combo's slam, so it does not.
      if (variant === 'impact' || variant === 'strikeImpact') {
        this.impactFx.play(x ?? 0, y ?? 0, z ?? 0, radius ?? 5, charge ?? 0, variant === 'impact');
      }
      return;
    }
    if (ability === ORBS_ID) {
      if (variant === 'orbsPop') this.orbs.popNow();
      return;
    }
    if (ability === CHOP_ID && this.drawn) {
      this.stroke = variant === 'chop4' ? 4 : variant === 'chop3' ? 3 : variant === 'chop2' ? 2 : 1;
      this.duration = duration || this.tuning.chopTime;
      Object.assign(this.start, this.current);
      this.elapsed = this.recovery = 0;
    }
    if (ability !== SWORD_ID) return;
    this.stroke = 0;
    this.spinning = variant === 'spin';
    if (this.spinning) {
      Object.assign(this.start, this.current);
      this.turn = 0;
    }
    if (variant === 'stow') {
      this.returning = this.drawn && this.age > 0;
      this.drawn = false;
      this.spinWeight = 0;
      Object.assign(this.current, GUARD);
      if (!this.returning) this.stow();
    } else if (!this.drawn) {
      this.drawn = true;
      this.returning = false;
      this.age = variant === 'draw' ? 0 : DRAW_TIME;
      this.props.cross.content.rotation.set(0, 0, 0);
      this.props.cross.free();
      this.props.strap.hide(0.15);
    }
  }

  private stow(): void {
    this.returning = false;
    this.props.swordMorph = 0;
    this.props.stowCross(0);
    this.props.strap.show(0.12);
    this.props.book.content.visible = this.props.flask.prop.content.visible = true;
  }

  /** Spinning in the air: the vertical flips. */
  get flipping(): boolean {
    return this.spinning && this.blend > 0.3;
  }

  /** Drawn, or still on its way back to the strap. */
  get out(): boolean {
    return this.drawn || this.returning;
  }

  /** Brace the shoulders and knees before fitting the hands to the moving hilt. */
  pose(pose: Pose, dt: number, planted: boolean, sprinting = false): void {
    const clock = this.props.swordClock;
    this.cutting = false;
    if (this.spinning) {
      this.turn = clock ? clock.turns * Math.PI * 2 : this.turn + dt * this.tuning.spinRate * Math.PI * 2;
      this.blend = clock ? clock.flipBlend : this.blend;
    } else {
      this.turn = damp(angleDelta(0, this.turn), 0, 22, dt);
      // Let the flip settle upright before the axis swings back to the top's.
      if (Math.abs(this.turn) < 0.05) this.blend = damp(this.blend, 0, 20, dt);
    }
    const feed = this.props.surfFeed;
    if (this.resets !== feed.resets || feed.phase !== 'off') {
      this.resets = feed.resets;
      if (this.returning) this.stow();
    }
    if (!this.drawn) {
      if (this.returning) {
        this.age -= dt * DRAW_TIME / STOW_TIME;
        if (this.age <= 0) this.stow();
      }
      return;
    }
    this.age = clock ? DRAW_TIME - clock.drawLeft : Math.min(DRAW_TIME, this.age + dt);
    this.spinWeight = damp(this.spinWeight, this.spinning ? 1 : 0, 30, dt);
    const free = !this.stroke && !this.spinning && this.age >= DRAW_TIME;
    // The LMB strike keeps the sword back until it makes one large swing from the charge to the floor.
    const strikeHold = this.strike && this.slam !== null;
    this.chargeW = damp(this.chargeW, (free && this.charging) || this.slam === 'hang' || strikeHold ? 1 : 0, 14, dt);
    this.diveW = damp(this.diveW, this.slam === 'dive' && !this.strike ? 1 : 0, 18, dt);
    this.kneelW = damp(this.kneelW, this.slam === 'kneel' && !this.strike ? 1 : 0, 16, dt);
    // The sword stays back until the ground is near, then swings through in the last half second.
    const arc = this.slam === 'kneel' ? 1 : this.slam === 'dive' ? 1 - this.eta / STRIKE_SWING_TIME : 0;
    this.swingU = strikeHold ? Math.max(this.swingU, Math.min(1, Math.max(0, arc))) : 0;
    this.swingW = damp(this.swingW, strikeHold && this.slam !== 'hang' ? 1 : 0, this.slam === 'kneel' ? 26 : 5, dt);
    this.throwW = damp(this.throwW, this.windup ? 1 : 0, 22, dt);
    this.holdW = damp(this.holdW, free && clock?.holding ? 1 : 0, 10, dt);
    this.carryW = damp(this.carryW, free && sprinting && !this.charging ? 1 : 0, 12, dt);
    if (this.stroke) {
      this.elapsed = clock?.strokeTime ?? this.elapsed + dt;
      const phase = this.elapsed / this.duration;
      // The local clock stops at the end of a strike. Only the return to guard is cosmetic.
      if (phase >= 1) this.recovery += dt;
      // A heavy blade drags out of every stroke and hangs a moment before it lets go.
      const returnTime = this.stroke === 3 ? 0.95 : 0.7;
      const recovery = (this.recovery - 0.14) / returnTime;
      sampleSwing(this.current, this.start, this.stroke, heavyPhase(this.stroke, phase), recovery);
      heft(this.weight, this.stroke, phase, recovery);
      this.cutting = phase >= 0.26 && phase <= (this.stroke === 3 ? 0.57 : 0.75);
      if (recovery >= 1) this.stroke = 0;
    } else {
      this.current.blend(this.spinning ? this.start : GUARD, SPIN, this.spinWeight);
      // In the air the blade is turned 45 degrees so it chops in the direction he is flipping.
      this.current.roll += FLIP_ROLL * this.blend * this.spinWeight;
      this.cutting = this.spinning;
    }
    if (!this.stroke) this.weight.pitch = this.weight.drop = this.weight.bend = 0;
    if (this.carryW > 0.001) this.current.blend(this.current, CARRY, this.carryW);
    if (this.chargeW > 0.001) this.current.blend(this.current, CHARGE, this.chargeW);
    // The 1 slam stabs straight down.
    if (this.diveW > 0.001) this.current.blend(this.current, SLAM_DIVE, this.diveW);
    if (this.kneelW > 0.001) this.current.blend(this.current, SLAM_KNEEL, this.kneelW);
    if (this.swingU > 0.001) overTheTop(this.current, CHARGE, this.swingU); // one arc, back to front over his head
    if (this.throwW > 0.001) this.current.blend(this.current, THROW, this.throwW);
    if (this.stroke || this.holdW > 0.001 || this.spinWeight > 0.001 || this.carryW > 0.001 || this.chargeW > 0.001 || this.diveW > 0.001 || this.kneelW > 0.001 || this.throwW > 0.001 || this.swingW > 0.001) {
      brace(pose, this.current, planted);
      addJoint(pose, 'scarf1', -0.66 * this.spinWeight);
      this.trailLegs(pose);
      // The weight of it: the whole body leans into the carry, arches back on the charge, and
      // coils and crashes through each stroke.
      // Joint pitch is negative forward; whole-body pitch is positive back.
      const trudge = this.holdW;
      pose.pitch += this.weight.pitch - 0.42 * this.carryW + 0.3 * this.chargeW - 0.18 * trudge;
      pose.drop += this.weight.drop + 0.08 * this.carryW + 0.14 * trudge;
      addJoint(pose, 'spine', -(this.weight.bend + 0.25 * this.carryW + 0.3 * trudge));
      addJoint(pose, 'chest', -(0.6 * this.weight.bend + 0.15 * this.carryW + 0.2 * trudge));
      for (const side of ['L', 'R'] as const) {
        addJoint(pose, `thigh${side}`, 0.3 * trudge);
        addJoint(pose, `shin${side}`, -0.55 * trudge);
      }
    }
  }

  /** Knees bent, the shins trailing behind, while he charges overhead. */
  private trailLegs(pose: Pose): void {
    const w = this.chargeW;
    if (w < 0.001) return;
    for (const side of ['L', 'R'] as const) {
      addJoint(pose, `thigh${side}`, 0.2 * w);
      addJoint(pose, `shin${side}`, -1.25 * w);
    }
  }

  /**
   * Turns the whole body: a top about his own vertical axis, wobbling as it goes, and as he leaves
   * the ground the axis swings round to his right-hand axis for front flips. One angle, so the
   * turn never jumps. Flips pivot about the middle of his body, the top about his feet.
   */
  private spinRoot(rig: ProceduralRig, time: number, dt: number): void {
    const spin = this.spinWeight;
    this.cloudW = damp(this.cloudW, this.spinning && this.blend < 0.5 ? 1 : 0, 14, dt);
    this.feet.copy(rig.root.position);
    if (spin < 0.001 && Math.abs(this.turn) < 1e-3) return;
    const top = 1 - this.blend;
    _yawQ.copy(rig.root.quaternion);
    _spinAxis.copy(UP).lerp(FLIP_AXIS, this.blend).normalize();
    _spinQ.setFromAxisAngle(_spinAxis, this.turn);
    const wobble = THREE.MathUtils.degToRad(this.look.spinWobble) * spin * top;
    _wobbleQ.setFromAxisAngle(_mid.set(Math.cos(this.turn / 3), 0, Math.sin(this.turn / 3)), wobble);
    _spinQ.premultiply(_wobbleQ);
    rig.root.quaternion.multiply(_spinQ);
    if (this.blend > 0.001) {
      _centre.set(0, 0.9 * rig.root.scale.y, 0);
      _turned.copy(_centre).applyQuaternion(_spinQ);
      _centre.sub(_turned).applyQuaternion(_yawQ);
      rig.root.position.addScaledVector(_centre, this.blend);
    }
    rig.root.position.y += this.look.spinHover * this.cloudW;
    void time;
  }

  /** Keep the cross outside his silhouette until the upper shaft has ignited.
   * Both endpoints follow this frame's rig, even during a fast vertical rise. */
  private drawPath(rig: ProceduralRig, progress: number): void {
    rig.socketFrame('back', _back, _backRotation);
    _back.add(_offset.set(...this.props.backOffset).applyQuaternion(_backRotation));
    const out = smooth(progress / 0.4);
    const forward = smooth((progress - 0.38) / 0.62);
    rig.socket('chest', _side);
    _side.add(_offset.set(-0.8, 0.16, 0.26 - 0.55 * forward).applyQuaternion(_rot));
    _raised.setFromAxisAngle(_axis.set(0, 0, 1), 0.32).premultiply(_rot);
    _grip.lerp(_back.lerp(_side, out), 1 - forward);
    _blade.slerp(_backRotation.slerp(_raised, out), 1 - forward);
    _axis.set(0, 1, 0).applyQuaternion(_blade);
  }

  /** Apply after the base pose. Carry the same cross from its back socket into both hands. */
  update(rig: ProceduralRig, time: number, frameDt = 1 / 60): void {
    this.spinRoot(rig, time, frameDt);
    if (!this.orbsMounted) {
      rig.root.add(this.orbs.root);
      this.orbsMounted = true;
    }
    this.orbs.update(frameDt, time);
    if (!this.drawn && !this.returning) {
      this.props.swordCharge = 0;
      return;
    }
    const { cross, book, flask } = this.props;
    if (cross.isHeld) cross.free(0.1);
    book.content.visible = !book.isHeld;
    flask.prop.content.visible = false;
    const progress = clamp(this.age / DRAW_TIME, 0, 1);
    this.props.swordMorph = smooth((progress - 0.32) / 0.55);
    // A sprint throw is a bigger sword, in the air and as it comes back to his hands.
    const grown = this.thrown?.away ? this.thrown.scale : 1;
    this.props.swordLength = (this.tuning.swordReach - 0.7) * grown;
    this.props.swordScale = this.look.swordScale * grown;
    this.props.swordTime = time;
    this.props.swordCharge = this.chargeW * this.airCharge;

    if (this.thrown?.away) {
      // The sword is in the air: it flies point first, and his hands are empty.
      _blade.setFromUnitVectors(UP, this.thrown.direction);
      _blade.multiply(_roll.setFromAxisAngle(UP, this.thrown.roll));
      cross.place(this.thrown.position, _blade);
      return;
    }
    const { bearing, roll, x, y, z } = this.current;
    rig.root.getWorldQuaternion(_rot);
    rig.socketFrame('chest', _grip, _chest);
    // Sweep the hands around the body with the actual shoulders, including pose smoothing.
    _roll.copy(_rot).invert().multiply(_chest);
    const yaw = _angles.setFromQuaternion(_roll, 'YXZ').y * this.current.stance;
    _offset.set(x, y, z).applyAxisAngle(_axis.set(0, 1, 0), yaw);
    const breath = (1 - this.current.stance) * (1 - this.spinWeight) * 0.025 * Math.sin(time * 2);
    // Stop the point at foot level even when the live reach setting changes.
    const clearance = _grip.y + y - rig.root.position.y - 0.07;
    const limit = -Math.asin(clamp(clearance / (this.props.swordLength + 0.25), 0, 1));
    const lift = Math.max(limit, this.current.lift + breath);
    _blade.setFromEuler(_angles.set(lift - Math.PI / 2, -bearing, 0, 'YXZ'));
    _blade.multiply(_roll.setFromAxisAngle(_axis.set(0, 1, 0), roll + Math.PI));
    if (this.returning) {
      // Stowing may start halfway through a swing.
      const carry = smooth((progress - 0.74) / 0.26);
      _offset.lerp(this.lastGrip, carry);
      _blade.slerp(this.lastBlade, carry);
    } else {
      this.lastGrip.copy(_offset);
      this.lastBlade.copy(_blade);
    }
    _grip.add(_offset.applyQuaternion(_rot));
    _blade.premultiply(_rot);
    _axis.set(0, 1, 0).applyQuaternion(_blade);
    if (progress < 1) this.drawPath(rig, progress);
    if (progress === 1) {
      constrainGrip(rig, 'L');
      constrainGrip(rig, 'R');
    }
    grip(rig, 'L', smooth(progress / 0.38));
    grip(rig, 'R', smooth((progress - 0.55) / 0.43));
    if (progress === 1) {
      // Attach the hilt between the palms. Their separation sets the cutting axis.
      rig.socket('handL', _left);
      rig.socket('handR', _right);
      _grip.lerpVectors(_left, _right, 0.5);
      _line.subVectors(_right, _left).normalize();
      _blade.premultiply(_roll.setFromUnitVectors(_axis, _line));
    }
    cross.place(_grip, _blade);
  }

  afterProps(scene: THREE.Object3D | null, dt: number): void {
    if (this.line) this.lineFx.update(scene, this.line, this.lineSpeed);
    if (this.cutting && scene && this.trail.mesh.parent !== scene) scene.add(this.trail.mesh);
    this.cloud.update(scene, this.feet, this.cloudW, this.turn);
    this.impactFx.update(scene, dt, this.slam === 'dive' && !this.strike, this.feet);
    this.trail.update(dt, this.cutting, this.props.board.blade.root, this.props.swordLength);
  }

  dispose(): void {
    this.trail.dispose();
    this.orbs.dispose();
    this.lineFx.dispose();
    this.cloud.dispose();
    this.impactFx.dispose();
  }
}
