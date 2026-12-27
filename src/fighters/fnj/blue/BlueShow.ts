// Swaps gold J for blue J and back (§14): the burst, the flight, the dart home. Render only.
import { Group, Vector3 } from 'three';
import type { GameEvents } from '../../../core/events';
import type { MotorSnapshot } from '../../../movement/types';
import { Puffs } from '../suit/Puffs';
import type { JView } from '../view/JView';
import type { ComicFx } from '../view/ComicFx';
import { ArmsView } from './ArmsView';
import { BlueView } from './BlueView';
import { MIDDLE } from './spots';

const _at = new Vector3();

export class BlueShow {
  readonly root = new Group();
  readonly body = new BlueView();
  private readonly arms = new ArmsView();
  private readonly burst = new Puffs(0x2477f6, 0.95, 30, 0.5, 1);
  private stage: 'off' | 'on' | 'home' = 'off';
  private entered = false;

  constructor(private readonly j: JView, private readonly comic: ComicFx) {
    this.root.add(this.body.root, this.arms.root, this.burst.mesh);
    this.body.root.visible = false;
  }

  /** J is away, and F stands on his own. */
  get active(): boolean { return this.stage !== 'off'; }

  onEvent(e: GameEvents['ability:used']): void {
    const { x, y, z } = e;
    if (x == null || y == null || z == null) return;
    if (e.ability === 'fnj.wild') {
      this.body.wild.start(e.variant, e.duration ?? 0.12, x, y, z);
      // The last of the round throws whoever it hits.
      if (e.variant === 'spin' && e.radius) this.comic.pow(_at.set(x, y, z), 1.7, 0.16);
      return;
    }
    if (e.ability === 'fnj.arms') {
      const { variant = '' } = e, arm = Number(variant.at(-1));
      if (variant === 'out') this.arms.open = true;
      else if (variant === 'in') this.arms.close();
      else if (variant.startsWith('grab')) this.arms.grab(arm, x, y, z, e.duration ?? 0.1, e.radius ?? 0.5);
      else if (variant.startsWith('free')) this.arms.free(arm);
      return;
    }
    switch (e.variant) {
      case 'enter':
        this.stage = 'on';
        this.entered = true;
        this.body.root.visible = this.arms.root.visible = true;
        this.burst.burst(x, y + MIDDLE, z, 2.4);
        return;
      case 'home':
        this.stage = 'home';
        return;
      case 'back':
        this.burst.burst(x, y + MIDDLE, z, 1.8);
        this.stop();
        this.j.takeLead();
    }
  }

  stop(): void {
    this.stage = 'off';
    this.body.root.visible = this.arms.root.visible = false;
    this.arms.close();
  }

  update(snap: Readonly<MotorSnapshot>, dt: number): void {
    this.burst.update(dt);
    if (!this.active) return;
    if (this.entered) this.body.begin(snap.facingYaw);
    this.entered = false;
    this.body.dart = this.stage === 'home' ? Math.min(1, this.body.dart + dt / 0.12) : 0;
    this.body.update(dt, _at.copy(snap.position).setY(snap.position.y + MIDDLE), snap.velocity, snap.facingYaw);
    this.arms.update(dt, this.body.middle, snap.position);
  }

  dispose(): void {
    this.body.dispose();
    this.arms.dispose();
    this.burst.dispose();
    this.root.removeFromParent();
  }
}
