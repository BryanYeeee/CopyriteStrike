// One prop. The beam splits at the guard for the sword and folds flat for Surf.
import { nightSource } from '../../render/NightLights';
import * as THREE from 'three';
import { LightBlade } from './ascend/LightBlade';
import { crossBoardShape, createShape, PART_NAMES, type PartName } from './crossBoardShape';

const WOOD = 0x8a5a33;
const GRAIN = 0x5c3a1f;
const GOLD = 0xf2c14e;

export class CrossBoard {
  readonly root = new THREE.Group();
  readonly blade = new LightBlade();
  private readonly meshes = {} as Record<PartName, THREE.Mesh>;
  private readonly wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.75 });
  private readonly grain = new THREE.MeshStandardMaterial({ color: GRAIN, roughness: 0.8 });
  private readonly gold = new THREE.MeshStandardMaterial({
    color: GOLD, emissive: GOLD, emissiveIntensity: 0.6, roughness: 0.4,
  });
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly shape = createShape();
  private readonly spill = nightSource(this.root, 0xffbc44, 12, 7);
  private morph = -1;
  private sword = -1;

  constructor() {
    for (const name of PART_NAMES) {
      const material = name.startsWith('grain') ? this.grain
        : name.startsWith('rail') ? this.gold : this.wood;
      const mesh = (this.meshes[name] = new THREE.Mesh(this.geometry, material));
      mesh.name = name;
      mesh.castShadow = true;
      this.root.add(mesh);
    }
    this.root.add(this.blade.root);
    this.setMorph(0);
  }

  get current(): number {
    return this.morph;
  }

  /** `length` is the blade's world length; `scale` fattens the blade, guard and grip around it. */
  setMorph(m: number, sword = 0, length = 0, time = 0, scale = 1, charge = 0): void {
    const k = THREE.MathUtils.lerp(1, scale, m === 0 ? sword : 0);
    if (this.root.scale.x !== k) this.root.scale.setScalar(k);
    length /= k;
    const clamped = Math.min(1, Math.max(0, m));
    if (clamped > 0) sword = 0;
    const changed = this.morph !== clamped || this.sword !== sword;
    if (!changed && !sword) return;
    if (!clamped) this.blade.update(sword, THREE.MathUtils.lerp(1.6 / 3, length, sword), time, charge);
    if (!changed) return;
    this.spill.gain = clamped;
    this.morph = clamped;
    this.sword = sword;
    this.blade.root.visible = clamped === 0;
    crossBoardShape(clamped, this.shape);
    for (const name of PART_NAMES) {
      const part = this.shape.parts[name];
      const mesh = this.meshes[name];
      mesh.visible = part.size[1] > 0;
      mesh.position.set(...part.position);
      mesh.rotation.z = part.rotZ;
      mesh.scale.set(Math.max(part.size[0], 1e-4), Math.max(part.size[1], 1e-4), Math.max(part.size[2], 1e-4));
    }
    const { beam, barL, barR, grainA, grainB } = this.meshes;
    beam.material = barL.material = barR.material = sword > 0 ? this.blade.material : this.wood;
    if (!clamped) {
      // A fixed seam at the crossbar keeps the upper shaft attached as it grows a point.
      const y = THREE.MathUtils.lerp(barL.position.y, 0.25, sword);
      this.blade.root.position.y = y;
      const grip = THREE.MathUtils.lerp(beam.scale.y / 2 + y, 0.63, sword);
      beam.scale.set(0.14 - 0.035 * sword, grip, 0.1);
      beam.position.y = y - grip / 2;
      const span = 0.45 + 0.065 * sword;
      barL.position.set(-span / 2, y, 0);
      barR.position.set(span / 2, y, 0);
      barL.scale.set(span, 0.12, 0.09 + 0.05 * sword);
      barR.scale.copy(barL.scale);
      const grain = 1 - sword * 4;
      grainA.visible = grainB.visible = grain > 0;
      if (grain > 0) {
        grainA.scale.y *= grain;
        grainB.scale.y *= grain;
      }
    }
    // The wood warms toward gold at the middle of the change, and the rails glow with the board.
    this.wood.emissive.setHex(GOLD);
    this.wood.emissiveIntensity = this.shape.glow * 0.7;
    this.gold.emissiveIntensity = 0.5 + 0.5 * clamped + this.shape.glow * 0.8;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.blade.dispose();
    this.wood.dispose();
    this.grain.dispose();
    this.gold.dispose();
  }
}
