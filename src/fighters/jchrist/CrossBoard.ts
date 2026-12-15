// The cross that becomes a surfboard: nine boxes shaped by `setMorph(m)`
// (docs/j-christ-kit.md §5). Render only; the shape itself is `crossBoardShape`.
import * as THREE from 'three';
import { crossBoardShape, createShape, PART_NAMES, type PartName } from './crossBoardShape';

const WOOD = 0x8a5a33;
const GRAIN = 0x5c3a1f;
const GOLD = 0xf2c14e;

export class CrossBoard {
  readonly root = new THREE.Group();
  private readonly meshes = {} as Record<PartName, THREE.Mesh>;
  private readonly wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.75 });
  private readonly grain = new THREE.MeshStandardMaterial({ color: GRAIN, roughness: 0.8 });
  private readonly gold = new THREE.MeshStandardMaterial({
    color: GOLD, emissive: GOLD, emissiveIntensity: 0.6, roughness: 0.4,
  });
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly shape = createShape();
  private morph = -1;

  constructor() {
    for (const name of PART_NAMES) {
      const material = name.startsWith('grain') ? this.grain
        : name.startsWith('rail') ? this.gold : this.wood;
      const mesh = (this.meshes[name] = new THREE.Mesh(this.geometry, material));
      mesh.castShadow = true;
      this.root.add(mesh);
    }
    this.setMorph(0);
  }

  get current(): number {
    return this.morph;
  }

  /** 0 is the cross, 1 the board. */
  setMorph(m: number): void {
    const clamped = Math.min(1, Math.max(0, m));
    if (clamped === this.morph) return;
    this.morph = clamped;
    crossBoardShape(clamped, this.shape);
    for (const name of PART_NAMES) {
      const part = this.shape.parts[name];
      const mesh = this.meshes[name];
      mesh.position.set(...part.position);
      mesh.rotation.z = part.rotZ;
      mesh.scale.set(Math.max(part.size[0], 1e-4), Math.max(part.size[1], 1e-4), Math.max(part.size[2], 1e-4));
    }
    // The wood warms toward gold at the middle of the change, and the rails glow with the board.
    this.wood.emissive.setHex(GOLD);
    this.wood.emissiveIntensity = this.shape.glow * 0.7;
    this.gold.emissiveIntensity = 0.5 + 0.5 * clamped + this.shape.glow * 0.8;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.wood.dispose();
    this.grain.dispose();
    this.gold.dispose();
  }
}
