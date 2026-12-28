// Poses one Gnasher: a gallop on all fours, an upright stalk, a pounce, a cling and a tumble,
// with two-bone limbs reaching for wherever the feet really are. Render only.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp } from '../../../core/math';
import type { Gnasher } from './Gnasher';
import { EMERGE } from './GnasherPack';
import { Gait, SIDES } from './gait';

const THIGH = 0.5, SHIN = 0.5, UPPER = 0.46, FOREARM = 0.5;
export const LEG = THIGH + SHIN, ARM = UPPER + FOREARM;
const LOIN = 0.27, CHEST = 0.42;
/** Ankles and wrists sit this far off the ground (m). */
const ANKLE = 0.07;
/** The middle of its body, which it tumbles about (m). */
const MIDDLE = 0.55;

const _m = new Matrix4(), _inverse = new Matrix4(), _q = new Quaternion(), _yaw = new Quaternion();
const _v = new Vector3(), _axis = new Vector3(), _scale = new Vector3();
const _x = new Vector3(), _y = new Vector3(), _z = new Vector3();
const _root = new Vector3(), _joint = new Vector3(), _end = new Vector3(), _pole = new Vector3();
const _loin = new Vector3(), _neck = new Vector3(), _air = new Vector3();
const UP = new Vector3(0, 1, 0);

interface LimbPose { upper: Matrix4; lower: Matrix4; end: Matrix4 }

const limb = (): LimbPose => ({ upper: new Matrix4(), lower: new Matrix4(), end: new Matrix4() });

/** A bone hanging down its own −Y from `a` to `b`, its front toward `front`. */
function bone(out: Matrix4, a: Vector3, b: Vector3, front: Vector3): void {
  _y.subVectors(a, b).normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z);
  out.makeBasis(_x, _y, _z).setPosition(a);
}

/** How big one is against the model, 0.94–1.08. */
export function bodySize(seed: number): number {
  return 0.94 + 0.14 * seed;
}

/** Where a body is as a whole: turned, tumbling about its middle, and climbing out of the sand. */
export function placeBody(g: Gnasher, at: Vector3, yaw: number, spin: number, out: Matrix4): Matrix4 {
  const size = bodySize(g.seed);
  const buried = g.phase === 'emerge' ? clamp(g.remaining / EMERGE, 0, 1) : 0;
  _yaw.setFromAxisAngle(UP, yaw + Math.PI);
  _q.setFromAxisAngle(_axis.set(g.spinX, 0, g.spinZ), spin).multiply(_yaw);
  _v.set(0, -MIDDLE, 0).applyQuaternion(_q).add(at);
  _v.y += MIDDLE - buried * buried * 1.5;
  // A fresh hit squashes it along the blow and springs back.
  const squash = g.sinceHit < 0.16 ? (1 - g.sinceHit / 0.16) * (g.hitstop > 0 ? 1 : Math.cos(g.sinceHit * 40)) : 0;
  return out.compose(_v, _q, _scale.set(size * (1 + 0.2 * squash), size * (1 - 0.22 * squash), size * (1 + 0.2 * squash)));
}

export class GnasherRig {
  readonly root = new Matrix4();
  readonly pelvis = new Matrix4();
  readonly chest = new Matrix4();
  readonly head = new Matrix4();
  readonly jaw = new Matrix4();
  readonly tongue = [new Matrix4(), new Matrix4(), new Matrix4()];
  readonly drool = new Matrix4();
  /** Hind left, hind right, fore right, fore left. */
  readonly limbs = [limb(), limb(), limb(), limb()];
  readonly gait = new Gait();
  /** Longest a planted limb had to stretch past its length last frame (m). For tests. */
  overreach = 0;
  private owner: Gnasher | null = null;
  private upright = 0;
  private aloft = 0;
  private gape = 0.3;
  private lag = 0;

  /**
   * `now` is any steadily rising clock (s). `fresh` replants it, after a spell unseen, `stride`
   * strides into its run.
   */
  pose(
    g: Gnasher, at: Vector3, yaw: number, spin: number, now: number, dt: number, fresh: boolean,
    stride = g.seed * 7,
  ): void {
    const speed = Math.hypot(g.velocity.x, g.velocity.z);
    const reset = fresh || this.owner !== g;
    const { phase } = g;
    const clinging = phase === 'cling';
    const airborne = clinging || g.flying || phase === 'leap' || (phase === 'rise' && g.clock < 0.12);
    const stalking = phase === 'hunt' && speed < 5;
    const upright = clinging ? 0.75 : stalking ? 1 - MathUtils.smoothstep(speed, 3.2, 5) : 0;
    const snap = reset ? 1 : 0;
    this.upright = snap ? upright : damp(this.upright, upright, 9, dt);
    this.aloft = snap ? Number(airborne) : damp(this.aloft, Number(airborne), airborne ? 22 : 15, dt);
    if (airborne && (reset || this.aloft > 0.95)) this.gait.reset(at.x, at.z, yaw, stride);
    else if (reset) this.gait.resume(at.x, at.z, yaw, speed, this.upright, stride);
    else if (!airborne) this.gait.advance(at.x, at.z, yaw, speed, this.upright, dt);
    this.owner = g;

    const u = this.upright, air = this.aloft;
    const run = MathUtils.smoothstep(speed, 4, 13) * (1 - air);
    const beat = this.gait.phase * Math.PI * 2;
    const jitter = Math.sin(now * 31 + g.seed * 50) * 0.5 + Math.sin(now * 47 + g.seed * 9) * 0.5;
    const crouch = phase === 'crouch' ? MathUtils.smoothstep(g.clock, 0, 0.14)
      : phase === 'skid' ? 1 - clamp(g.clock / 0.3, 0, 1) : 0;

    const buried = phase === 'emerge' ? clamp(g.remaining / EMERGE, 0, 1) : 0;
    placeBody(g, at, yaw, spin, this.root);
    _inverse.copy(this.root).invert();

    // Spine: gathered as the hind feet land, stretched out as the fore feet reach.
    const flex = 0.42 * run * Math.cos(beat - 0.5);
    const rock = 0.16 * run * Math.sin(beat - 0.6);
    const lift = 0.075 * run * Math.cos(beat - 5.3);
    const reared = buried * 0.5;
    const writhe = clinging ? Math.sin(now * 17 + g.seed * 30) : 0;
    const pitch = lerp(1.42, 0.5, u) + rock - crouch * 0.05 - reared + 0.1 * writhe;
    const py = lerp(0.66, 0.84, u) + lift - crouch * 0.2;
    const pz = lerp(-0.34, -0.12, u) - crouch * 0.12;
    const loinPitch = pitch - flex - (1 - u) * 0.08, chestPitch = pitch + flex * 0.8 + crouch * 0.12;
    const sway = lerp(0.1 * run, 0.12, u) * Math.sin(u > 0.5 ? beat : beat - 1);
    this.pelvis.makeRotationX(loinPitch).multiply(_m.makeRotationY(sway)).setPosition(0, py, pz);
    _loin.set(0, py + LOIN * Math.cos(loinPitch), pz + LOIN * Math.sin(loinPitch));
    this.chest.makeRotationX(chestPitch).multiply(_m.makeRotationY(-sway * 1.5))
      .multiply(_m.makeRotationZ(0.09 * writhe)).setPosition(_loin);
    _neck.set(0, CHEST, 0.02).applyMatrix4(this.chest);

    // Head: thrust out and snapping; no eyes, so it casts about when it stalks.
    const cast = u * (1 - air) * Math.sin(Math.floor(now * 2.3 + g.seed * 10) * 2.4) * 0.5;
    const bite = clinging ? Math.abs(Math.sin(now * 13 + g.seed * 20)) : 0;
    const nod = -0.12 - 0.3 * crouch + 0.16 * run * Math.sin(beat + 1.2) + (clinging ? 0.45 - 0.5 * bite : 0) - reared;
    this.head.makeRotationY(cast + 0.09 * jitter * (0.4 + run))
      .multiply(_m.makeRotationX(nod - (phase === 'leap' ? 0.35 : 0)))
      .multiply(_m.makeRotationZ(0.16 * run * Math.sin(beat * 0.5 + g.seed * 6) + cast * 0.5))
      .setPosition(_neck);
    const gape = clinging ? 0.15 + 0.85 * bite
      : g.flying ? 0.95 : phase === 'leap' || crouch > 0 ? 1.05
        : 0.32 + 0.24 * run * (1 + Math.sin(beat)) + 0.07 * jitter + 0.2 * u;
    this.gape = damp(this.gape, gape, clinging ? 60 : 22, dt);
    this.jaw.copy(this.head).multiply(_m.makeTranslation(0, -0.045, -0.02)).multiply(_m.makeRotationX(this.gape * 0.85));

    // The tongue streams back in a run and hangs when it stalks, a beat behind the head.
    this.lag = damp(this.lag, run, 8, dt);
    const whip = Math.sin(now * (6 + 9 * this.lag) + g.seed * 12);
    for (let i = 0; i < 3; i++) {
      const joint = this.tongue[i];
      joint.copy(i ? this.tongue[i - 1] : this.jaw)
        .multiply(_m.makeTranslation(i ? 0 : 0.03 * (g.body % 2 ? 1 : -1), i ? 0 : 0.045, i ? 0.13 : 0.2))
        .multiply(_m.makeRotationX([0.1, 0.65, 0.5][i] * (1 - 0.5 * this.lag) + whip * 0.22 * (i + 1) * 0.6))
        .multiply(_m.makeRotationY((g.body % 2 ? 1 : -1) * (0.15 + 0.75 * this.lag) + 0.2 * whip));
    }
    // Drool hangs straight down in the world and trails behind.
    _v.set(0, 0.0, 0.3).applyMatrix4(this.jaw);
    const string = 0.75 + 0.45 * Math.sin(now * 3.1 + g.seed * 40);
    this.drool.makeRotationX(0.95 * this.lag + 0.15 * whip).scale(_scale.set(1, string, 1)).setPosition(_v);

    this.overreach = 0;
    for (let i = 0; i < 4; i++) this.reachFor(i, g, now, beat, writhe);

    // From its own space to the world.
    const { root } = this;
    for (const part of [this.pelvis, this.chest, this.head, this.jaw, this.drool]) part.premultiply(root);
    for (const part of this.tongue) part.premultiply(root);
    for (const { upper, lower, end } of this.limbs) {
      upper.premultiply(root);
      lower.premultiply(root);
      end.premultiply(root);
    }
  }

  private reachFor(i: number, g: Gnasher, now: number, beat: number, writhe: number): void {
    const hind = i < 2, side = SIDES[i], u = this.upright, air = this.aloft;
    const foot = this.gait.feet[i];
    if (hind) _root.set(0.125 * side, -0.02, 0).applyMatrix4(this.pelvis);
    else _root.set(0.235 * side, CHEST - 0.1, 0).applyMatrix4(this.chest);
    _end.set(foot.x, foot.y, foot.z).applyMatrix4(_inverse);
    _end.y += ANKLE;
    // Upright, its arms swing free with the claws out.
    if (!hind && u > 0) {
      _air.set(0.36 * side, 0.62 + 0.05 * Math.sin(now * 9 + side), 0.36 + 0.14 * Math.sin(beat + (side > 0 ? Math.PI : 0)));
      _end.lerp(_air, u);
    }
    if (air > 0) {
      this.airborne(i, g, now, writhe, _air);
      _end.lerp(_air, air);
    }
    const a = hind ? THIGH : UPPER, b = hind ? SHIN : FOREARM;
    if (hind) _pole.set(0.3 * side, 0.1, 1);
    else _pole.set(0.55 * side, lerp(0.25, -0.5, u), -1);
    _v.subVectors(_end, _root);
    const wanted = _v.length();
    if (foot.planted && air < 0.05 && (hind || u < 0.05)) this.overreach = Math.max(this.overreach, wanted - a - b);
    const d = clamp(wanted, Math.abs(a - b) + 0.12, a + b - 0.004);
    _v.divideScalar(wanted || 1);
    _end.copy(_root).addScaledVector(_v, d);
    const along = (a * a + d * d - b * b) / (2 * d);
    const out = Math.sqrt(Math.max(0, a * a - along * along));
    _joint.copy(_pole).addScaledVector(_v, -_pole.dot(_v)).normalize().multiplyScalar(out)
      .addScaledVector(_v, along).add(_root);
    const { upper, lower, end } = this.limbs[i];
    bone(upper, _root, _joint, _pole);
    bone(lower, _joint, _end, _pole);
    // A planted foot lies flat; off the ground it trails, claws curling.
    const free = Math.max(air, hind ? 0 : u);
    const curl = (foot.planted ? 0 : 1.1 * Math.sin(Math.PI * foot.swing)) * (1 - free) + (hind ? 0.9 : 0.35) * free;
    end.makeRotationX(curl).setPosition(_end);
    if (!hind) end.multiply(_m.makeRotationY(0.25 * side));
  }

  /** Where a hand or foot goes off the ground, in the body's own space. */
  private airborne(i: number, g: Gnasher, now: number, writhe: number, out: Vector3): void {
    const hind = i < 2, side = SIDES[i];
    if (g.phase === 'leap') {
      const spread = MathUtils.smoothstep(g.clock, 0, 0.18);
      if (hind) out.set(0.24 * side, 0.42, lerp(-0.3, -1.2, spread));
      else out.set(lerp(0.25, 0.5, spread) * side, lerp(0.4, 1.0, spread), lerp(0.5, 1.02, spread));
    } else if (g.phase === 'cling') {
      if (hind) out.set(0.3 * side, 0.36 + 0.05 * writhe * side, 0.32);
      else out.set(0.26 * side, 1.0 + 0.16 * writhe * side, 0.62);
    } else {
      // Thrown: everything flails.
      const t = now * 19 + i * 2.1 + g.seed * 30;
      out.set((0.42 + 0.16 * Math.sin(t)) * side, 0.62 + 0.42 * Math.cos(t * 0.9), (hind ? -0.62 : 0.62) + 0.3 * Math.sin(t * 0.8));
    }
  }
}
