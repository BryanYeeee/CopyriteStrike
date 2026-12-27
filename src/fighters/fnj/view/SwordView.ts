import { CylinderGeometry, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAIRS, type Pair, type PairId } from '../arsenal/pairs';
import { buildBlade } from './swordModels';

/** The briar whip wound round the sword forearm while another blade is out. */
function buildCoil(): Mesh<BufferGeometry, MeshStandardMaterial> {
  const rings = [0, 1, 2].map((i) => {
    const ring = new CylinderGeometry(0.074 - i * 0.003, 0.07 - i * 0.003, 0.032, 9);
    return ring.rotateZ(0.3).translate(0, -0.08 - i * 0.075, 0);
  });
  const geometry = mergeGeometries(rings);
  for (const ring of rings) ring.dispose();
  const coil = new Mesh(geometry, new MeshStandardMaterial({ color: 0x4fae7e, flatShading: true }));
  coil.name = 'Briar coil';
  coil.visible = false;
  coil.castShadow = true;
  return coil;
}

/** One draw call on the wrist, with the blade along the slash ribbon's axis. */
export class SwordView extends Mesh<BufferGeometry, MeshStandardMaterial> {
  readonly coil = buildCoil();
  private readonly blades = new Map<PairId, BufferGeometry>();

  constructor() {
    super(undefined, new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    this.rotation.set(-Math.PI / 2, -0.38, 0);
    this.position.y = -0.06;
    this.castShadow = true;
    for (const { id } of PAIRS) this.blades.set(id, buildBlade(id));
    this.equip(PAIRS[0]);
  }

  equip(pair: Pair): void {
    this.name = pair.sword;
    this.geometry = this.blades.get(pair.id)!;
    this.coil.visible = pair.id !== 'grass';
  }

  dispose(): void {
    this.coil.removeFromParent();
    this.coil.geometry.dispose();
    this.coil.material.dispose();
    this.removeFromParent();
    for (const blade of this.blades.values()) blade.dispose();
    this.material.dispose();
  }
}
