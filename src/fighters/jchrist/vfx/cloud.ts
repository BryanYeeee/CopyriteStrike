// The cloud under a cloud jump (docs/j-christ-kit.md §4): a ring of soft white puffs that
// swells, drifts apart and fades. World space, pooled, no collider. Presentation only.
import * as THREE from 'three';
import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const cloudSection = defineSection({
  id: 'cloud', label: 'Cloud jump', scope: 'fighter', order: 70, collapsed: true,
  params: {
    cloudBurstTime: num('Swell time', 0.12, 0.02, 0.5, 0.01, 's'),
    cloudDuration: num('Lifetime', 0.7, 0.2, 2, 0.05, 's'),
    cloudSize: num('Cloud size', 1.3, 0.4, 4, 0.05, 'm', { hint: 'Ring diameter' }),
    cloudPuffs: int('Puffs', 10, 4, 24),
    cloudDrift: num('Drift', 0.8, 0, 4, 0.05, 'm/s', { hint: 'Puffs move apart' }),
  },
});

export type CloudTuning = SectionValues<typeof cloudSection>;

const CLOUDS = 4;
const MAX_PUFFS = 24;
const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();

interface Cloud {
  age: number;
  /** Puff ring phase, so successive clouds differ. */
  phase: number;
  readonly origin: THREE.Vector3;
}

/** Same number in, same number out: a repeatable 0..1 for puff `i`. */
const hash = (i: number, salt: number) => (((i + 1) * 0.618033 + salt * 0.381966) % 1 + 1) % 1;

export class CloudEffect {
  readonly root = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xc8d8f0, emissiveIntensity: 0.5 }),
    CLOUDS * MAX_PUFFS,
  );
  private readonly clouds: Cloud[] = Array.from({ length: CLOUDS }, () => ({
    age: Infinity, phase: 0, origin: new THREE.Vector3(),
  }));
  private cursor = 0;
  private spawned = 0;

  constructor(private readonly tuning: CloudTuning) {
    this.mesh.frustumCulled = false; // instances sit far from the origin
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  spawn(at: THREE.Vector3): void {
    const cloud = this.clouds[this.cursor]!;
    this.cursor = (this.cursor + 1) % CLOUDS;
    cloud.age = 0;
    cloud.phase = (this.spawned++ * 0.7) % (Math.PI * 2);
    cloud.origin.copy(at);
  }

  update(frameDt: number): void {
    const t = this.tuning;
    let count = 0;
    for (const cloud of this.clouds) {
      if (cloud.age >= t.cloudDuration) continue;
      cloud.age += frameDt;
      if (cloud.age >= t.cloudDuration) continue;
      const swell = Math.min(1, cloud.age / Math.max(t.cloudBurstTime, 1e-3));
      const eased = 1 - (1 - swell) * (1 - swell);
      const life = cloud.age / t.cloudDuration;
      const fade = 1 - life * life; // shrinks away
      for (let i = 0; i < t.cloudPuffs; i++) {
        const angle = cloud.phase + (i / t.cloudPuffs) * Math.PI * 2 + (hash(i, 1) - 0.5) * 0.4;
        const ring = (0.3 + 0.7 * eased) * t.cloudSize * 0.5 * (0.7 + 0.3 * hash(i, 2));
        const out = ring + t.cloudDrift * cloud.age * (0.6 + 0.4 * hash(i, 3));
        _position.set(
          cloud.origin.x + Math.cos(angle) * out,
          cloud.origin.y + 0.08 + (hash(i, 4) - 0.5) * 0.18 - life * 0.1,
          cloud.origin.z + Math.sin(angle) * out,
        );
        const size = t.cloudSize * 0.17 * (0.7 + 0.5 * hash(i, 5)) * eased * fade;
        this.mesh.setMatrixAt(count++, _matrix.compose(_position, IDENTITY, _scale.setScalar(size)));
      }
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
