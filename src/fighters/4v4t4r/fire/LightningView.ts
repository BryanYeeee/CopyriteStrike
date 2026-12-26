import { nightSource } from '../../../render/NightLights';
import { Group, Vector3 } from 'three';
import type { CharacterPresenter } from '../../types';
import { boltMesh, setBolt } from '../../../vfx/bolt';

const SEGMENTS = 44;
/** Jagged side branches thrown off the trunk. */
const FORKS = 16;
const FORK_SEGMENTS = 4;
const ARCS = 8;
/** How often the beam re-branches, and how long it takes to fade from the base (s). */
const REBRANCH = 0.035;
const FADE = 0.15;

const left = new Vector3();
const right = new Vector3();
const chest = new Vector3();
const start = new Vector3();
const root = new Vector3();
const tip = new Vector3();

/** The arcs crawling up her arms, and the beam. Render only. */
export class LightningView {
  readonly root = new Group();
  private readonly core = boltMesh(SEGMENTS, 0xffffff);
  private readonly glow = boltMesh(SEGMENTS, 0x8fd8ff);
  private readonly stray = boltMesh(SEGMENTS, 0x5fb4ff);
  private readonly arcs = boltMesh(ARCS * 2, 0x8fd8ff);
  private readonly forks = boltMesh(FORKS * FORK_SEGMENTS, 0x8fd8ff);
  private readonly bolt = nightSource(this.core, 0x96c9ff, 115, 17);
  private readonly chargeLight = nightSource(this.arcs, 0x81baff, 24, 9);
  private clock = 0;
  private fade = 0;

  constructor() {
    this.bolt.to = new Vector3();
    this.root.add(this.core, this.glow, this.stray, this.arcs, this.forks);
    this.reset();
  }

  reset(): void {
    this.fade = 0;
    this.core.visible = this.glow.visible = this.stray.visible = false;
    this.arcs.visible = this.forks.visible = false;
  }

  update(
    presenter: CharacterPresenter, dt: number, charge: number, firing: boolean, from: Vector3, to: Vector3,
  ): void {
    this.clock -= dt;
    const redraw = this.clock <= 0;
    if (redraw) this.clock = REBRANCH;
    const started = charge > 0 && !this.arcs.visible;
    this.arcs.visible = charge > 0;
    this.chargeLight.gain = charge;
    if (charge > 0 && (redraw || started)) {
      presenter.getSocket('handL', left);
      presenter.getSocket('handR', right);
      presenter.getSocket('chest', chest);
      this.chargeLight.from.lerpVectors(left, right, 0.5);
      const width = 0.015 + 0.035 * charge;
      setBolt(this.arcs, 0, ARCS, right, chest, 0.16, width);
      setBolt(this.arcs, ARCS, ARCS, chest, left, 0.16, width);
      this.arcs.instanceMatrix.needsUpdate = true;
    }
    const lit = this.fade > 0;
    this.fade = firing ? FADE : Math.max(0, this.fade - dt);
    this.core.visible = this.glow.visible = this.stray.visible = this.forks.visible = this.fade > 0;
    this.bolt.gain = this.fade / FADE;
    if (this.fade <= 0 || (!redraw && lit)) return;
    start.lerpVectors(from, to, 1 - this.fade / FADE);
    this.bolt.from.copy(start);
    this.bolt.to!.copy(to);
    // Three thin strands that wander apart and cross.
    setBolt(this.core, 0, SEGMENTS, start, to, 0.3, 0.085);
    setBolt(this.glow, 0, SEGMENTS, start, to, 0.65, 0.045);
    setBolt(this.stray, 0, SEGMENTS, start, to, 1.05, 0.025);
    for (let i = 0; i < FORKS; i++) {
      root.lerpVectors(start, to, (i + Math.random()) / FORKS);
      tip.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).multiplyScalar(3.4).add(root);
      setBolt(this.forks, i * FORK_SEGMENTS, FORK_SEGMENTS, root, tip, 0.5, 0.025);
    }
    this.core.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true;
    this.forks.instanceMatrix.needsUpdate = this.stray.instanceMatrix.needsUpdate = true;
  }
}
