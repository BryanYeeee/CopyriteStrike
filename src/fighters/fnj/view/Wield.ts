// The sword in F's hand between strokes: carried easily, a different way for whatever he is doing, and
// changed for the next one. He puts the old one away over his shoulder and pulls the new one out of his
// backpack; the grass sword unwinds from round his forearm, and winds back on. Render only.
import { MathUtils, Vector3 } from 'three';
import { damp } from '../../../core/math';
import { setJoint, type Pose } from '../../../presentation/pose';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import type { Sword } from '../arsenal/swords';
import { bump } from './moves';
import { Pack } from './Pack';
import { SwordView } from './SwordView';

/** His arm: ahead, out and the elbow (rad); and which way the blade points: right, up, back. */
interface Carry { readonly arm: readonly [number, number, number]; readonly way: readonly [number, number, number] }
const CARRIES = {
  /** Low by his hip, the tip up in front of him and a little out. */
  guard: { arm: [0.05, 0.32, 1.1], way: [0.42, 0.66, -0.62] },
  /** Over his shoulder. */
  run: { arm: [0.5, 0.42, 1.95], way: [0.42, 0.62, 0.66] },
  /** Trailing behind him. */
  low: { arm: [-0.1, 0.6, 0.75], way: [0.62, 0.34, 0.7] },
  /** Out wide. */
  air: { arm: [0.45, 1, 0.7], way: [0.62, 0.78, -0.1] },
} satisfies Record<string, Carry>;
export type CarryName = keyof typeof CARRIES;

/** Changing swords (s): out of the pack, or out of his arm; and when his hand is at the pack, as a share. */
const DRAW = 0.44;
const UNSHEATHE = 0.62;
const AT_PACK = 0.36;
/** The old blade is back round his arm by this share. */
const WOUND = 0.3;
/** Unsheathing: his hands meet at his hip, then part. */
const MEET = 0.58;
/** The blade's angle over his head: in front of him, and down in the pack (rad). */
const AHEAD = 0.75;
const DOWN = 4.1;
const EASE = 13;
const UP = new Vector3(0, 1, 0);
export const BLADE = new Vector3(0, 0, -1);
const GRASS: Sword['name'] = 'Green';
const _way = new Vector3();
const _hand = new Vector3();
const _shoulder = new Vector3();

export class Wield {
  readonly blade = new SwordView();
  readonly pack = new Pack();
  private readonly arm = new Vector3(...CARRIES.guard.arm);
  private readonly way = new Vector3(...CARRIES.guard.way);
  private held: Sword;
  private next: Sword | null = null;
  private time = Infinity;
  private length = DRAW;
  /** How far the grass blade has grown out of his wrist. */
  private grown = 1;

  constructor(first: Sword) {
    this.held = first;
    this.blade.equip(first);
  }

  get grass(): boolean { return this.held.name === GRASS; }

  /** Changes to `sword`. */
  take(sword: Sword): void {
    if ((this.next ?? this.held) === sword) return;
    this.next = sword;
    this.length = sword.name === GRASS ? UNSHEATHE : DRAW;
    this.time = 0;
  }

  get reaching(): boolean { return !!this.next; }

  /** The new one is in his hand now: he needs it. */
  ready(): void {
    if (!this.next) return;
    this.blade.equip(this.next);
    this.held = this.next;
    this.grown = this.grass ? 0.05 : 1;
    this.next = null;
  }

  /** 0..1 through a change; 1 when he isn't. */
  private get share(): number { return Math.min(1, this.time / this.length); }

  /** `carry`: what he is doing; `sway`: the bounce of his run, -1..1; `struck`: how far a stroke has the arm. */
  update(dt: number, carry: CarryName, sway: number, struck: number): void {
    const { arm, way, blade } = this;
    this.time += dt;
    if (struck > 0 || this.share >= AT_PACK) this.ready();
    const to = CARRIES[carry];
    arm.set(damp(arm.x, to.arm[0], EASE, dt), damp(arm.y, to.arm[1], EASE, dt), damp(arm.z, to.arm[2], EASE, dt));
    way.set(damp(way.x, to.way[0], EASE, dt), damp(way.y, to.way[1], EASE, dt), damp(way.z, to.way[2], EASE, dt));
    const { share } = this;
    if (this.grass) {
      if (this.next) this.grown = 1 - MathUtils.smoothstep(share, 0, WOUND);
      else if (struck > 0) this.grown = Math.min(1, this.grown + dt / 0.05);
      else if (share < 1) this.grown = 0.05 + 0.95 * MathUtils.smoothstep(share, MEET, 0.86) + 0.18 * bump(share, 0.76, 0.88, 1);
      else this.grown = 1;
    }
    blade.grow(this.grown);
    this.pack.update(dt, this.held.name, 0.09 * sway);
  }

  /** Lays his arm, and the rest of him while he changes swords, over the pose. */
  lay(pose: Pose, sway: number): void {
    const { arm, share } = this;
    let { x, y: out, z: elbow } = arm;
    x += 0.14 * sway;
    if (share < 1) {
      // Up and back over his shoulder.
      const over = bump(share, 0, AT_PACK, this.grass ? 0.52 : 0.75);
      x = MathUtils.lerp(x, 2.75, over);
      out = MathUtils.lerp(out, 0.25, over);
      elbow = MathUtils.lerp(elbow, 2.1, over);
      twist(pose, -0.5 * over + (this.sheathed > 0 ? 0.75 * this.sheathed - 0.5 * this.flung : 0), 0.16 * over - 0.12 * this.flung);
      if (!this.sheathed) {
        setJoint(pose, 'upperArmL', 0.7 * over, 0, -0.45 - 0.3 * over);
        setJoint(pose, 'foreArmL', 1.3);
      } else setJoint(pose, 'upperArmL', -0.6 * this.flung, 0, -0.4 - 0.7 * this.flung);
    }
    setJoint(pose, 'upperArmR', x, 0, out);
    setJoint(pose, 'foreArmR', elbow);
  }

  /** Unsheathing: his hands are together, 0..1; and flung apart. */
  private get sheathed(): number { return this.grass && !this.next ? bump(this.share, AT_PACK, MEET, 0.8) : 0; }
  private get flung(): number { return this.grass && !this.next ? bump(this.share, MEET, 0.84, 1.01) : 0; }

  /** Points the blade, `yaw` being the way he faces. Call once he is posed. */
  point(rig: ProceduralRig, yaw: number, sway: number): void {
    const { share, way, sheathed, flung } = this;
    _way.copy(way).normalize();
    _way.y += 0.1 * sway;
    if (share < 1 && !(this.grass && !this.next)) {
      // Over his head and down behind him, and back over with the new one.
      const away = share < AT_PACK;
      const t = away ? MathUtils.smoothstep(share, 0, AT_PACK) : 1 - (1 - (share - AT_PACK) / (1 - AT_PACK)) ** 2.2;
      const angle = away ? MathUtils.lerp(AHEAD, DOWN, t) : MathUtils.lerp(DOWN, AHEAD, t);
      _hand.set(0.22, Math.sin(angle), -Math.cos(angle));
      _way.lerp(_hand, 1 - MathUtils.smoothstep(share, 0.72, 1));
    } else if (share < 1) {
      // Along his own forearm, as if that were the scabbard; then out.
      rig.aim('upperArmR', _hand.set(-0.1, -0.9, -0.5).applyAxisAngle(UP, yaw), sheathed);
      rig.aim('foreArmR', _hand.set(-0.95, -0.05, -0.45).applyAxisAngle(UP, yaw), sheathed);
      _hand.set(0.85, 0.12, -0.5).applyAxisAngle(UP, yaw);
      rig.aim('upperArmR', _hand, flung);
      rig.aim('foreArmR', _hand, flung);
      _way.lerp(_hand.set(-0.95, 0.05, -0.45), sheathed).lerp(_hand.set(0.9, 0.3, -0.4), flung);
      // His other hand takes hold at the wrist and draws it out.
      rig.jointPosition('handR', _hand);
      rig.jointPosition('upperArmL', _shoulder);
      _hand.sub(_shoulder);
      rig.aim('upperArmL', _hand, sheathed);
      rig.aim('foreArmL', _hand, sheathed);
    }
    rig.aim('handR', _way.normalize().applyAxisAngle(UP, yaw), 1, BLADE);
  }

  dispose(): void {
    this.blade.dispose();
    this.pack.dispose();
  }
}

/** Turns his shoulders with his eyes still ahead. */
function twist(pose: Pose, turn: number, bend: number): void {
  setJoint(pose, 'spine', bend, 0.5 * turn);
  setJoint(pose, 'chest', bend, 0.5 * turn);
  setJoint(pose, 'neck', -bend, -0.5 * turn);
  setJoint(pose, 'head', -0.5 * bend, -0.5 * turn);
}
