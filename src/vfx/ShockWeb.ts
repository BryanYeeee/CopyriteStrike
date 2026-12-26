// The electric web's look: a line of web flies out, then current runs along it. Render only.
import { nightSource } from '../render/NightLights';
import * as THREE from 'three';
import { PALETTE } from '../render/atmosphere';
import { boltMesh, setBolt } from './bolt';
import type { VfxTuning } from './tuning';

const SEGMENTS = 16;
const ARCS = 2;
/** Short forks where the web is stuck (art, not tuning). */
const END_FORKS = 6;
const END_REACH = 0.7;
const WEB_WIDTH = 0.035;

const _tip = new THREE.Vector3();
const _fork = new THREE.Vector3();

export class ShockWeb {
  readonly root = new THREE.Group();
  private readonly web = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: PALETTE.web }), 1,
  );
  private readonly arcs = boltMesh(ARCS * SEGMENTS + END_FORKS, PALETTE.electric);
  private readonly spill = nightSource(this.root, 0x55caff, 26, 8);
  private age = 0;
  private travel = 0;
  private refresh = 0;

  constructor(private readonly tuning: VfxTuning) {
    this.spill.to = new THREE.Vector3();
    this.web.frustumCulled = false;
    this.root.add(this.web, this.arcs);
    this.root.visible = false;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  /** A new web, reaching its end after `travel` seconds. */
  cast(travel: number): void {
    this.age = 0;
    this.refresh = 0;
    this.travel = travel;
    this.root.visible = true;
    // Nothing to show until the first update places the pieces.
    this.web.count = 0;
    this.arcs.count = 0;
  }

  update(hand: THREE.Vector3, end: THREE.Vector3, frameDt: number): void {
    const t = this.tuning;
    this.age += frameDt;
    this.refresh -= frameDt;
    if (this.age >= this.travel + t.boltLife) {
      this.root.visible = false;
      return;
    }
    const flown = this.travel > 0 ? Math.min(1, this.age / this.travel) : 1;
    _tip.lerpVectors(hand, end, flown);
    this.spill.from.copy(hand);
    this.spill.to!.copy(_tip);
    this.spill.gain = flown < 1 ? 0.25 : 1 - (this.age - this.travel) / t.boltLife;
    this.web.count = 1;
    setBolt(this.web, 0, 1, hand, _tip, 0, WEB_WIDTH);
    this.web.instanceMatrix.needsUpdate = true;
    if (flown < 1 || this.refresh > 0) return;
    this.refresh = t.boltRefresh;
    this.arcs.count = ARCS * SEGMENTS + END_FORKS;
    for (let i = 0; i < ARCS; i++) {
      setBolt(this.arcs, i * SEGMENTS, SEGMENTS, hand, end, t.boltJitter, t.boltWidth);
    }
    for (let i = 0; i < END_FORKS; i++) {
      _fork.randomDirection().multiplyScalar(END_REACH * (0.4 + 0.6 * Math.random())).add(end);
      setBolt(this.arcs, ARCS * SEGMENTS + i, 1, end, _fork, 0, t.boltWidth * 0.7);
    }
    this.arcs.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.web, this.arcs]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }
}
