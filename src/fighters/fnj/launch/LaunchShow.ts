// Launching F as the two of them show it (§13): J bent double with F on his rear, the shot, the
// chase, and F quivering in whatever he hit. Render only.
import { Group, MathUtils, Vector3 } from 'three';
import { damp } from '../../../core/math';
import type { GameEvents } from '../../../core/events';
import { SIZE } from '../duo/formation';
import { REAR } from './LaunchF';
import { Puffs } from '../suit/Puffs';
import type { ComicFx } from '../view/ComicFx';
import type { FView } from '../view/FView';
import type { JView } from '../view/JView';
import { Cheeks } from './Cheeks';
import { FOLD_TIME, OPEN_TIME } from './Drift';
import { Parasol } from './Parasol';
import { Streaks } from './Streaks';

/** J is his own size again this long after the shot (s). */
const SHRINK = 0.15;
/** Turns a second about his own length. */
const SPIN = 2.2;
const QUIVER = 0.5;
/** F's middle, above his feet and J's (m). */
const MIDDLE_F = 1.025, MIDDLE_J = 0.635 * SIZE;
const _f = new Vector3();
const _j = new Vector3();

export class LaunchShow {
  readonly root = new Group();
  private readonly cheeks = new Cheeks();
  private readonly streaks = new Streaks();
  private readonly parasol = new Parasol();
  private readonly smoke = new Puffs(0xf4ead6, 0.8, 14, 0.5, 0.5);
  private phase: 'off' | 'load' | 'squash' | 'fly' | 'stuck' | 'drift' | 'fold' = 'off';
  private time = 0;
  private loadTime = 1;
  private size = 1;
  /** How big J gets. */
  private growth = 1.8;
  private readonly dir = new Vector3(0, 0, -1);

  constructor(private readonly f: FView, private readonly j: JView, private readonly comic: ComicFx) {
    this.root.add(this.cheeks.root, this.parasol.root, this.streaks.root, this.smoke.mesh);
  }

  /** Both bodies are where the launch says. */
  get active(): boolean { return this.phase !== 'off'; }
  /** F's body is the arrow, so his sword does nothing of its own. */
  get stiff(): boolean { return this.active && !this.hanging; }
  private get hanging(): boolean { return this.phase === 'drift' || this.phase === 'fold'; }
  /** They move with the leader's own speed. */
  get moving(): boolean { return !this.active || this.flying || this.hanging; }
  /** Fast enough that the ticks would show. */
  get flying(): boolean { return this.phase === 'fly'; }
  get loaded(): boolean { return this.phase === 'load' || this.phase === 'squash'; }

  set color(hex: number) { this.streaks.color = hex; }

  onEvent(e: GameEvents['ability:used']): void {
    this.time = 0;
    if (e.x == null || e.y == null || e.z == null) return;
    switch (e.variant) {
      case 'load':
        this.phase = 'load';
        this.loadTime = e.duration || 0.01;
        this.growth = e.radius ?? this.growth;
        return;
      case 'squash':
        this.phase = 'squash';
        return;
      case 'fire': {
        this.phase = 'fly';
        const { x, y, z } = this.j.rig.root.position;
        this.smoke.burst(x, y + 1, z, 2.2);
        this.streaks.start();
        return;
      }
      case 'impact':
        this.phase = 'stuck';
        this.smoke.burst(e.x, e.y, e.z, 2.6);
        this.comic.pow(_f.set(e.x, e.y, e.z).addScaledVector(this.dir, -0.4), 3, 0.22);
        return;
      case 'open':
        this.phase = 'drift';
        this.f.arrow = this.f.roll = 0;
        this.f.tumble();
        this.smoke.burst(e.x, e.y + 2, e.z, 1.6);
        return;
      case 'fold':
        this.phase = 'fold';
        return;
      case 'land':
        this.f.tumble();
    }
    this.stop();
  }

  stop(): void {
    this.phase = 'off';
    this.f.arrow = this.f.quiver = this.f.roll = 0;
    this.j.dive = this.j.recoil = 0;
  }

  /** Before the bodies are posed, once their feet are placed. */
  update(dt: number, fFeet: Readonly<Vector3>, jFeet: Readonly<Vector3>): void {
    const { f, j, dir } = this;
    this.time += dt;
    const { phase, time } = this;
    this.smoke.update(dt);
    const load = phase === 'load' ? MathUtils.clamp(time / this.loadTime, 0, 1) : 1;
    // He swells past his size and settles, then snaps back once F has gone.
    const swell = load + 0.25 * Math.sin(Math.PI * load);
    this.size = this.loaded ? 1 + (this.growth - 1) * swell : damp(this.size, 1, 3 / SHRINK, dt);
    j.grown = this.size;
    j.cannon = this.loaded ? MathUtils.smoothstep(load, 0, 0.6) : Math.max(0, j.cannon - dt / SHRINK);
    if (!this.active) {
      this.streaks.update(dt, null, dir, 0);
      return;
    }
    _f.copy(fFeet).y += MIDDLE_F;
    if (this.loaded) {
      // From J's rear, the way he will go.
      _j.copy(jFeet).y += REAR.up;
      _j.x -= Math.sin(this.yaw) * REAR.out;
      _j.z -= Math.cos(this.yaw) * REAR.out;
      this.rear.copy(_j);
      _f.sub(_j);
      if (_f.lengthSq() > 0.05) dir.copy(_f).normalize();
      f.arrow = MathUtils.smoothstep(load, 0.35, 1);
      j.recoil = phase === 'squash' ? Math.min(1, j.recoil + dt / 0.07) : 0;
      f.way.copy(dir);
      return;
    }
    j.cannon = 0;
    j.recoil = 0;
    _j.copy(jFeet).y += MIDDLE_J;
    if (phase === 'fly' && _j.distanceToSquared(_f) > 1) dir.subVectors(_f, _j).normalize();
    f.way.copy(dir);
    j.way.copy(dir);
    f.arrow = 1;
    j.dive = phase === 'fly' ? Math.min(1, j.dive + dt / 0.1) : Math.max(0, j.dive - dt / 0.15);
    if (phase === 'fly') f.roll += 2 * Math.PI * SPIN * dt;
    f.quiver = phase === 'stuck' ? Math.exp(-time / QUIVER) : 0;
    if (this.hanging) f.arrow = f.quiver = f.roll = 0;
    this.streaks.update(dt, phase === 'fly' ? _f : null, dir, f.roll);
  }

  /** Once both are posed: the rear grows out of J's hips, squashes, and snaps out after F as it shrinks. */
  finish(dt: number): void {
    const { j, dir, time, phase } = this;
    const shot = phase === 'fly' ? time / SHRINK : 1;
    const size = this.loaded ? j.cannon * (this.size / this.growth) : phase === 'fly' && shot < 1 ? 1 - shot * shot : 0;
    if (this.loaded) this.grip.copy(this.rear);
    const { parasol } = this;
    parasol.open = MathUtils.clamp(parasol.open + (phase === 'drift' ? dt / OPEN_TIME : -dt / FOLD_TIME), 0, 1);
    j.rig.root.visible = !parasol.shown;
    parasol.update(dt, _j.copy(j.feet).setY(j.feet.y + MIDDLE_J), this.f.rig.socket('back', _f), this.yaw);
    j.rig.jointPosition('hips', _j);
    this.cheeks.update(_j, this.grip, dir, this.yaw, size, this.loaded ? j.recoil : -1.2);
  }

  /** Where the rear grips, now and as F left. */
  private readonly rear = new Vector3();
  private readonly grip = new Vector3();

  /** The leader's: which way J's rear points. */
  yaw = 0;

  dispose(): void {
    this.cheeks.dispose();
    this.parasol.dispose();
    this.streaks.dispose();
    this.smoke.dispose();
    this.root.removeFromParent();
  }
}
