// The breath streaming in, then steam blown out in billowing puffs. Render only.
import { publishInstances } from '../vfx/instances';
import {
  BoxGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3,
} from 'three';
import type { Combatant } from '../../../combat/types';
import { noise } from '../../../vfx/EnergyParticles';
import type { AirTuning } from './tuning';

const STREAKS = 90;
const PUFFS = 320;
const DRAG = 3.2;

const place = new Vector3();
const scale = new Vector3();
const forward = new Vector3();
const side = new Vector3();
const up = new Vector3();
const turn = new Quaternion();
const matrix = new Matrix4();
const Z = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);

export class SteamView {
  readonly root = new Group();
  private readonly streaks = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.7, depthWrite: false }), STREAKS);
  private readonly cloud = new InstancedMesh(new IcosahedronGeometry(0.5, 1),
    new MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.28, depthWrite: false }), PUFFS);
  private readonly puffs = Array.from({ length: PUFFS }, () => ({
    position: new Vector3(), velocity: new Vector3(), age: 1, life: 1, size: 0,
  }));
  private next = 0;
  private time = 0;

  constructor() {
    for (const mesh of [this.streaks, this.cloud]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
  }

  blow(from: Vector3, dir: Vector3, reach: number, halfAngle: number, charge: number): void {
    side.crossVectors(dir, UP);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    up.crossVectors(side, dir);
    const count = 70 + Math.round(150 * charge);
    for (let i = 0; i < count; i++) {
      const puff = this.puffs[this.next]!;
      this.next = (this.next + 1) % PUFFS;
      const around = noise(i + 17) * Math.PI * 2;
      const wide = Math.tan(halfAngle) * Math.sqrt(noise(i + 53));
      puff.velocity.copy(dir)
        .addScaledVector(side, Math.cos(around) * wide)
        .addScaledVector(up, Math.sin(around) * wide)
        .normalize()
        // Drag stops it about where the blast ends.
        .multiplyScalar(reach * DRAG * (0.35 + 0.75 * noise(i + 91)));
      puff.position.copy(from);
      puff.age = -0.12 * noise(i + 133);
      puff.life = 0.45 + 0.4 * noise(i + 171);
      puff.size = (0.5 + noise(i + 7)) * (0.8 + 1.4 * charge);
    }
  }

  update(self: Combatant, charge: number | null, t: AirTuning, dt: number): void {
    this.time += dt;
    this.streaks.count = this.cloud.count = 0;
    if (charge !== null) this.breathe(self, charge, t);
    for (const puff of this.puffs) {
      if (puff.age >= puff.life) continue;
      puff.age += dt;
      if (puff.age < 0) continue;
      const k = Math.min(1, puff.age / puff.life);
      puff.position.addScaledVector(puff.velocity, dt);
      puff.velocity.multiplyScalar(Math.exp(-DRAG * dt));
      puff.velocity.y += 2.5 * dt;
      const size = puff.size * (0.25 + 1.5 * k) * (1 - k * k * k);
      this.cloud.setMatrixAt(this.cloud.count++, matrix.compose(puff.position, turn.identity(), scale.setScalar(size)));
    }
    publishInstances(this.streaks);
    publishInstances(this.cloud);
  }

  reset(): void {
    for (const puff of this.puffs) puff.age = puff.life;
    this.streaks.count = this.cloud.count = 0;
  }

  /** Wind drawn from a cone in front onto her mouth. */
  private breathe(self: Combatant, charge: number, t: AirTuning): void {
    forward.set(-Math.sin(self.facingYaw), 0, -Math.cos(self.facingYaw));
    side.crossVectors(forward, UP);
    const x = self.position.x + forward.x * 0.4;
    const y = self.position.y + self.height * 0.85;
    const z = self.position.z + forward.z * 0.4;
    const spread = Math.tan(((t.inhaleCone / 2) * Math.PI) / 180);
    for (let i = 0; i < STREAKS; i++) {
      // Each runs from far out to her lips, faster as the breath fills.
      const k = 1 - ((this.time * (0.8 + 1.4 * charge) + noise(i)) % 1);
      const far = t.inhaleReach * 0.6 * k;
      const around = noise(i + 17) * Math.PI * 2;
      const out = far * spread * noise(i + 53);
      place.set(x, y, z).addScaledVector(forward, far + 0.3)
        .addScaledVector(side, Math.cos(around) * out).addScaledVector(UP, Math.sin(around) * out);
      scale.set(x - place.x, y - place.y, z - place.z).normalize();
      turn.setFromUnitVectors(Z, scale);
      const width = 0.025 + 0.02 * charge;
      this.streaks.setMatrixAt(this.streaks.count++, matrix.compose(place, turn, scale.set(width, width, 0.25 + 0.5 * k)));
    }
  }
}
