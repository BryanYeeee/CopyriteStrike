// Expanding rings of air (docs/characters/m-man.md §6.5): thin, soft, left where he was. Pooled;
// only live rings hang in the figure, converted from world space each frame.
import * as THREE from 'three';
import { defineSection, num, type SectionValues } from '../../../config/params';

export const airRingsSection = defineSection({
  id: 'airRings', label: 'Air rings', scope: 'fighter', order: 68, collapsed: true,
  params: {
    ringCount: num('Rings per dodge', 3, 0, 6, 1),
    accelRingEvery: num('Accel ring every', 0.3, 0.1, 2, 0.05, 's'),
  },
});
export type AirRingsTuning = SectionValues<typeof airRingsSection>;

const POOL = 8;
const LIFE = 0.35;
/** Seconds between one ring of a burst and the next. */
const STAGGER = 0.06;

interface Ring {
  readonly mesh: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  readonly position: THREE.Vector3;
  readonly drift: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  age: number;
  size: number;
}

const NORMAL = new THREE.Vector3(0, 0, 1);
const _inverse = new THREE.Quaternion();

export class AirRings {
  private readonly geometry = new THREE.TorusGeometry(1, 0.025, 6, 40);
  private readonly rings: Ring[] = Array.from({ length: POOL }, () => ({
    mesh: new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
      color: 0xf2f8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })),
    position: new THREE.Vector3(),
    drift: new THREE.Vector3(),
    turn: new THREE.Quaternion(),
    age: Infinity,
    size: 1,
  }));
  private next = 0;

  /** `count` rings around `centre`, facing `normal`, drifting back along `drift`. World space. */
  burst(
    centre: THREE.Vector3, normal: THREE.Vector3, drift: THREE.Vector3, count: number, size = 1,
    color = 0xf2f8ff,
  ): void {
    for (let i = 0; i < Math.min(POOL, Math.round(count)); i++) {
      const ring = this.rings[this.next]!;
      this.next = (this.next + 1) % POOL;
      ring.age = -i * STAGGER;
      ring.mesh.material.color.setHex(color);
      ring.size = size * (1 + 0.15 * i);
      ring.position.copy(centre).addScaledVector(drift, i * 0.04);
      ring.drift.copy(drift).multiplyScalar(0.25);
      ring.turn.setFromUnitVectors(NORMAL, normal);
    }
  }

  update(root: THREE.Object3D, dt: number): void {
    for (const ring of this.rings) {
      const { mesh } = ring;
      if (ring.age === Infinity) continue;
      ring.age += dt;
      if (ring.age >= LIFE) {
        ring.age = Infinity;
        mesh.removeFromParent();
        continue;
      }
      if (ring.age < 0) continue;
      if (mesh.parent !== root) root.add(mesh);
      const t = ring.age / LIFE;
      const scale = root.scale.x || 1;
      root.updateWorldMatrix(true, false);
      root.worldToLocal(mesh.position.copy(ring.position).addScaledVector(ring.drift, ring.age));
      mesh.quaternion.copy(_inverse.copy(root.quaternion).invert()).multiply(ring.turn);
      mesh.scale.setScalar((ring.size * (0.45 + 0.8 * t * (2 - t))) / scale);
      mesh.material.opacity = 0.6 * (1 - t);
    }
  }

  dispose(): void {
    this.geometry.dispose();
    for (const { mesh } of this.rings) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
  }
}
