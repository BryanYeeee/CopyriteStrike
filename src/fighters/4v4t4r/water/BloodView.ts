import {
  BoxGeometry, CapsuleGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3,
} from 'three';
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
  /** A red glow over the whole body. */
  private readonly shell = new Mesh(new CapsuleGeometry(1, 1, 4, 10), new MeshBasicMaterial({
    color: 0xe0102a, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  private time = 0;

  constructor() {
    this.motes.frustumCulled = false;
    this.motes.visible = false;
    this.motes.userData.skipSoulMask = true;
    this.shell.visible = false;
    this.shell.userData.skipSoulMask = true;
    this.root.add(this.motes, this.shell);
  }

  update(dt: number, target: Combatant | null): void {
    this.time += dt;
    this.motes.visible = this.shell.visible = target !== null;
    if (!target) return;
    this.shell.position.copy(target.position).y += target.height / 2;
    const wide = target.radius * (1.15 + 0.06 * Math.sin(this.time * 18));
    // The unit capsule is three tall.
    this.shell.scale.set(wide, target.height / 2.8, wide);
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
    this.motes.visible = this.shell.visible = false;
  }
}
