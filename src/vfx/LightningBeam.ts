// The electric web's look: a bolt from the hand, a burst at its end, a crackle on the hand.
import * as THREE from 'three';
import { PALETTE } from '../render/atmosphere';
import { boltMesh, setBolt } from './bolt';
import type { VfxTuning } from './tuning';

const SEGMENTS = 10;
/** Short forks at the far end and on the hand (art, not tuning). */
const END_FORKS = 6;
const HAND_FORKS = 4;
const END_REACH = 0.9;
const HAND_REACH = 0.3;

const _tip = new THREE.Vector3();

export class LightningBeam {
  readonly mesh = boltMesh(SEGMENTS + END_FORKS + HAND_FORKS, PALETTE.electric);
  private readonly end = new THREE.Vector3();
  private left = 0;
  private refresh = 0;

  constructor(private readonly tuning: VfxTuning) {
    this.mesh.visible = false;
  }

  strike(end: THREE.Vector3): void {
    this.end.copy(end);
    this.left = this.tuning.boltLife;
    this.refresh = 0;
    this.mesh.visible = true;
    // Nothing to show until the first update places the pieces.
    this.mesh.count = 0;
  }

  update(hand: THREE.Vector3, frameDt: number): void {
    const t = this.tuning;
    this.left -= frameDt;
    this.refresh -= frameDt;
    if (this.left <= 0) {
      this.mesh.visible = false;
      return;
    }
    if (this.refresh > 0) return;
    this.refresh = t.boltRefresh;
    this.mesh.count = SEGMENTS + END_FORKS + HAND_FORKS;
    setBolt(this.mesh, 0, SEGMENTS, hand, this.end, t.boltJitter, t.boltWidth);
    this.forks(SEGMENTS, END_FORKS, this.end, END_REACH);
    this.forks(SEGMENTS + END_FORKS, HAND_FORKS, hand, HAND_REACH);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }

  private forks(start: number, count: number, at: THREE.Vector3, reach: number): void {
    for (let i = 0; i < count; i++) {
      _tip.randomDirection().multiplyScalar(reach * (0.4 + 0.6 * Math.random())).add(at);
      setBolt(this.mesh, start + i, 1, at, _tip, 0, this.tuning.boltWidth * 0.6);
    }
  }
}
