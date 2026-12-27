// The Aww Yeah punch as the two of them show it (§11): where the fists meet, where both arms stop, the ink.
import { Vector3 } from 'three';
import { ComicFx } from './ComicFx';
import type { FView } from './FView';
import { GrassArm } from './GrassArm';
import { BACK, lash, OUT_FROM } from './heroPose';
import type { JView } from './JView';

/** The drawn arms stop at this share of the punch's length. */
const REACH = 0.8;
/** How far each fist leans away from the other, so neither hides the other (m). */
const APART = 0.45;
/** They bump at this share of the time to contact. */
const BUMP_AT = 0.24;
const _way = new Vector3();
const _side = new Vector3();
const _at = new Vector3();
const _other = new Vector3();

export class HeroShow {
  readonly arm = new GrassArm();
  readonly comic = new ComicFx();
  private time = Infinity;
  private contact = 1;
  private end = 1;
  private cheer = 1;
  private bumped = false;
  private yelled = false;

  constructor(private readonly f: FView, private readonly j: JView) {}

  /** They stand level and face the same way. */
  get level(): boolean { return this.time < this.end; }

  /** `x, y, z`: as far as it hits, ahead of F's shoulder. */
  start(duration: number, charge: number, hold: number, x: number, y: number, z: number): void {
    const { f, j } = this;
    const from = f.rig.root.position;
    const contact = this.contact = duration * charge, after = duration - contact;
    this.time = 0;
    this.end = duration;
    this.cheer = contact + hold;
    this.bumped = this.yelled = false;
    _way.set(x - from.x, 0, z - from.z);
    const reach = _way.length() * REACH;
    _way.normalize();
    _side.set(-_way.z, 0, _way.x);
    const share = f.cheerAt = j.cheerAt = Math.min(1, hold / after);
    // J steps up level with F: both arms measure from F's line.
    const across = _at.subVectors(j.rig.root.position, from).length();
    for (const [body, s, off] of [[f, -1, 0], [j, 1, across]] as const) {
      _at.copy(from).addScaledVector(_way, reach).addScaledVector(_side, off + s * APART).setY(y);
      body.start(duration, charge, _at.x, _at.y, _at.z, 'hero');
      if (body === f) this.arm.start(contact * OUT_FROM, contact, contact + after * (share + BACK[0]), contact + after * (share + BACK[1] + 0.06), _at);
    }
  }

  /** Both fists hit. */
  land(): void {
    for (const body of [this.f, this.j]) this.comic.pow(body.aim, 3.6, 0.26);
  }

  stop(): void {
    this.time = Infinity;
    this.arm.stop();
    this.comic.stop();
  }

  /** After both bodies are posed. */
  update(dt: number): void {
    const { f, j, contact } = this;
    this.time += dt;
    const { time } = this;
    if (this.level) {
      // Between the two of them, wherever they have got to.
      f.rig.jointPosition('upperArmR', _at);
      j.rig.jointPosition('upperArmL', _other);
      _way.set(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
      f.meet.lerpVectors(_at, _other, 0.5).addScaledVector(_way, 0.4);
      j.meet.copy(f.meet);
      if (!this.bumped && time >= contact * BUMP_AT) {
        this.bumped = true;
        this.comic.pow(f.meet, 0.75, 0.1);
      }
      if (!this.yelled && time >= this.cheer) {
        this.yelled = true;
        _at.lerpVectors(f.feet, j.feet, 0.5);
        this.comic.yell(_at.x, _at.y + 3.5, _at.z);
      }
    }
    this.arm.update(dt, f.rig.jointPosition('upperArmR', _side), time > contact ? lash((time - contact) / (this.end - contact)) : 1);
  }

  dispose(): void {
    this.arm.dispose();
    this.comic.dispose();
  }
}
