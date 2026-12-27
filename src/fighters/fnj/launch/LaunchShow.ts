// Launching F as the two of them show it (§13): J bent double with F on his rear, the shot, the
// chase, and F quivering in whatever he hit. Render only.
import { Group, MathUtils, Vector3 } from 'three';
import { damp } from '../../../core/math';
import type { GameEvents } from '../../../core/events';
import { SIZE } from '../duo/formation';
import { Puffs } from '../suit/Puffs';
import type { ComicFx } from '../view/ComicFx';
import type { FView } from '../view/FView';
import type { JView } from '../view/JView';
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
  private readonly streaks = new Streaks();
  private readonly smoke = new Puffs(0xf4ead6, 0.8, 14, 0.5, 0.5);
  private phase: 'off' | 'load' | 'squash' | 'fly' | 'stuck' = 'off';
  private time = 0;
  private loadTime = 1;
  private size = 1;
  /** How big J gets. */
  private growth = 1.8;
  private readonly dir = new Vector3(0, 0, -1);

  constructor(private readonly f: FView, private readonly j: JView, private readonly comic: ComicFx) {
    this.root.add(this.streaks.root, this.smoke.mesh);
  }

  /** Both bodies are where the launch says. */
  get active(): boolean { return this.phase !== 'off'; }
  /** They move with the leader's own speed. */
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
      _j.copy(jFeet).y += 1.2 * SIZE;
      _j.x -= Math.sin(this.yaw) * 0.5 * SIZE;
      _j.z -= Math.cos(this.yaw) * 0.5 * SIZE;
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
    this.streaks.update(dt, phase === 'fly' ? _f : null, dir, f.roll);
  }

  /** The leader's: which way J's rear points. */
  yaw = 0;

  dispose(): void {
    this.streaks.dispose();
    this.smoke.dispose();
    this.root.removeFromParent();
  }
}
