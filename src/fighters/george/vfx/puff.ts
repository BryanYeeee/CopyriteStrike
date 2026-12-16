// The tiny fart puff (docs/characters/george-pig.md §4.3): a flat ring of small pale
// green-grey puffs, like J Christ's cloud: it swells, drifts apart and fades, in world space. An effect only, with no collider.
import * as THREE from 'three';
import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const puffSection = defineSection({
  id: 'puff', label: 'Fart puff', scope: 'fighter', order: 70, collapsed: true,
  params: {
    puffSize: num('Puff size', 1, 0.2, 3, 0.05, 'm', { hint: 'Ring diameter' }),
    puffSwell: num('Swell time', 0.12, 0.02, 0.5, 0.01, 's'),
    puffDrift: num('Drift', 0.7, 0, 4, 0.05, 'm/s', { hint: 'Puffs move apart' }),
    puffDuration: num('Lifetime', 0.6, 0.1, 2, 0.05, 's'),
    puffCount: int('Puffs', 10, 3, 16),
  },
});

export type PuffTuning = SectionValues<typeof puffSection>;

const BURSTS = 4;
const MAX_PUFFS = 16;
const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();

interface Burst {
  age: number;
  phase: number;
  readonly origin: THREE.Vector3;
}

/** Same number in, same number out: a repeatable 0..1 for puff `i`. */
const hash = (i: number, salt: number) => (((i + 1) * 0.618033 + salt * 0.381966) % 1 + 1) % 1;

export class PuffEffect {
  readonly root = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xb5c4a0, emissive: 0x6f7d5f, emissiveIntensity: 0.4 }),
    BURSTS * MAX_PUFFS,
  );
  private readonly bursts: Burst[] = Array.from({ length: BURSTS }, () => ({
    age: Infinity, phase: 0, origin: new THREE.Vector3(),
  }));
  private cursor = 0;
  private spawned = 0;

  constructor(private readonly tuning: PuffTuning) {
    this.mesh.frustumCulled = false; // instances sit far from the origin
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  /** A ring of puffs lying flat at `at`. */
  spawn(at: THREE.Vector3): void {
    const burst = this.bursts[this.cursor]!;
    this.cursor = (this.cursor + 1) % BURSTS;
    burst.age = 0;
    burst.phase = (this.spawned++ * 0.7) % (Math.PI * 2);
    burst.origin.copy(at);
  }

  update(frameDt: number): void {
    const t = this.tuning;
    let count = 0;
    for (const burst of this.bursts) {
      if (burst.age >= t.puffDuration) continue;
      burst.age += frameDt;
      if (burst.age >= t.puffDuration) continue;
      const swell = Math.min(1, burst.age / Math.max(t.puffSwell, 1e-3));
      const eased = 1 - (1 - swell) * (1 - swell);
      const life = burst.age / t.puffDuration;
      const fade = 1 - life * life; // shrinks away
      for (let i = 0; i < t.puffCount; i++) {
        const angle = burst.phase + (i / t.puffCount) * Math.PI * 2 + (hash(i, 1) - 0.5) * 0.4;
        const ring = (0.3 + 0.7 * eased) * t.puffSize * 0.5 * (0.7 + 0.3 * hash(i, 2));
        const out = ring + t.puffDrift * burst.age * (0.6 + 0.4 * hash(i, 3));
        _position.set(
          burst.origin.x + Math.cos(angle) * out,
          burst.origin.y + 0.08 + (hash(i, 4) - 0.5) * 0.18 - life * 0.1,
          burst.origin.z + Math.sin(angle) * out,
        );
        const size = t.puffSize * 0.17 * (0.7 + 0.5 * hash(i, 5)) * eased * fade;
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
