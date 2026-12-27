// Swaps gold J for blue J and back (§14): the burst, the flight, the dart home. Render only.
import { Group, Vector3 } from 'three';
import type { GameEvents } from '../../../core/events';
import type { MotorSnapshot } from '../../../movement/types';
import { Puffs } from '../suit/Puffs';
import type { JView } from '../view/JView';
import { BlueView } from './BlueView';

/** His middle above his feet (m). */
const MIDDLE = 0.65;
const _at = new Vector3();

export class BlueShow {
  readonly root = new Group();
  readonly body = new BlueView();
  private readonly burst = new Puffs(0x2477f6, 0.95, 30, 0.5, 1);
  private stage: 'off' | 'on' | 'home' = 'off';
  private entered = false;

  constructor(private readonly j: JView) {
    this.root.add(this.body.root, this.burst.mesh);
    this.body.root.visible = false;
  }

  /** J is away, and F stands on his own. */
  get active(): boolean { return this.stage !== 'off'; }

  onEvent(e: GameEvents['ability:used']): void {
    const { x, y, z } = e;
    if (x == null || y == null || z == null) return;
    switch (e.variant) {
      case 'enter':
        this.stage = 'on';
        this.entered = true;
        this.body.root.visible = true;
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
    this.body.root.visible = false;
  }

  update(snap: Readonly<MotorSnapshot>, dt: number): void {
    this.burst.update(dt);
    if (!this.active) return;
    if (this.entered) this.body.begin(snap.facingYaw);
    this.entered = false;
    this.body.dart = this.stage === 'home' ? Math.min(1, this.body.dart + dt / 0.12) : 0;
    this.body.update(dt, _at.copy(snap.position).setY(snap.position.y + MIDDLE), snap.velocity, snap.facingYaw);
  }

  dispose(): void {
    this.body.dispose();
    this.burst.dispose();
    this.root.removeFromParent();
  }
}
