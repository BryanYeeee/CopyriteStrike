import {
  BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, type Quaternion, type Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from '../../../vfx/EnergyParticles';

// All details use wall-local coordinates, merged once, including the back face.
function finish(): BufferGeometry {
  const pieces: BufferGeometry[] = [];
  const tint = new Color();
  function add(shape: BufferGeometry, color: number, x: number, y: number, z: number) {
    tint.setHex(color);
    const colors = new Float32Array(shape.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
    pieces.push(shape.translate(x, y, z));
  }
  add(new BoxGeometry(), 0x68412e, 0, 0, 0);
  // Broken, overlapping strata of packed mud with darker damp soil near the base.
  const clay = [0x513325, 0x603c2a, 0x724732, 0x815238, 0x925f41, 0xa46e49];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 125; i++) {
      const width = 0.045 + 0.24 * noise(i + 510);
      const height = 0.022 + 0.102 * noise(i + 630);
      const x = (noise(i + 910) - 0.5) * (1 - width);
      const y = (noise(i + 310) - 0.5) * (1 - height);
      const depth = 0.018 + 0.082 * noise(i + 410);
      const shade = Math.floor(noise(i) * 4 + (y + 0.5) * 2);
      add(new BoxGeometry(width, height, depth), clay[shade]!, x, y, side * (0.495 + depth / 2));
    }
  }
  for (let i = 0; i < 20; i++) {
    const height = 0.012 + noise(i + 113) * 0.043;
    add(new BoxGeometry(0.05, height, 0.98), clay[3 + i % 3]!,
      (i + 0.5) / 20 - 0.5, 0.495, 0);
  }
  return mergeGeometries(pieces);
}

export class WallView extends Mesh<BufferGeometry, MeshStandardMaterial> {
  private readonly stripe = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: 0xffcf75 }));

  constructor() {
    super(finish(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
    this.visible = false;
    this.add(this.stripe);
  }

  sync(center: Vector3, rotation: Quaternion, size: Vector3, hp: number): void {
    this.position.copy(center);
    this.quaternion.copy(rotation);
    this.scale.copy(size);
    this.material.color.setScalar(0.5 + 0.5 * hp);
    this.stripe.visible = hp < 1;
    this.stripe.scale.set(hp, 0.021, 1.21);
    this.stripe.position.set((hp - 1) / 2, 0.38, 0);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.stripe.geometry.dispose();
    this.stripe.material.dispose();
  }
}
