// The soft white puff every cloud is built from: one sphere and one material, shared by the
// cloud jump, the nimbus ride and the spinning-top cloud. Reference counted, so the last
// owner to let go frees them.
import * as THREE from 'three';

let geometry: THREE.SphereGeometry | null = null;
let material: THREE.MeshLambertMaterial | null = null;
let owners = 0;

export interface Puffs {
  readonly geometry: THREE.SphereGeometry;
  readonly material: THREE.MeshLambertMaterial;
}

export function acquirePuffs(): Puffs {
  owners++;
  geometry ??= new THREE.SphereGeometry(1, 14, 10);
  material ??= new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xc8d8f0, emissiveIntensity: 0.5 });
  return { geometry, material };
}

export function releasePuffs(): void {
  if (--owners > 0) return;
  owners = 0;
  geometry?.dispose();
  material?.dispose();
  geometry = material = null;
}

/** Same number in, same number out: a repeatable 0..1 for puff `i`. */
export const hash = (i: number, salt: number): number => (((i + 1) * 0.618033 + salt * 0.381966) % 1 + 1) % 1;
