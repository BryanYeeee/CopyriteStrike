import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, Group } from 'three';
import type { Combatant } from '../../../combat/types';
import { noise } from '../../../vfx/EnergyParticles';

const MOTES = 16;

const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const matrix = new Matrix4();

/** A few crimson motes twitching around whoever she has hold of. Nothing reaches out to them. */
export class BloodView {
  readonly root = new Group();
  private readonly motes = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({
    color: 0xc4162f, transparent: true, opacity: 0.85,
  }), MOTES);
  private time = 0;

  constructor() {
    this.motes.frustumCulled = false;
    this.motes.visible = false;
    this.motes.userData.skipSoulMask = true;
    this.root.add(this.motes);
  }

  update(dt: number, target: Combatant | null): void {
    this.time += dt;
    this.motes.visible = target !== null;
    if (!target) return;
    const step = Math.floor(this.time * 20);
    for (let i = 0; i < MOTES; i++) {
      const angle = i * 2.4;
      const out = target.radius * (1.25 + 0.5 * noise(i));
      const jitter = (noise(step + i * 13) - 0.5) * 0.16;
      place.set(
        Math.cos(angle) * out + jitter,
        target.height * noise(i + 41) + (noise(step + i * 29) - 0.5) * 0.16,
        Math.sin(angle) * out - jitter,
      ).add(target.position);
      this.motes.setMatrixAt(i, matrix.compose(place, turn, scale.setScalar(0.05 + 0.07 * noise(i + 7))));
    }
    this.motes.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    this.motes.visible = false;
  }
}
