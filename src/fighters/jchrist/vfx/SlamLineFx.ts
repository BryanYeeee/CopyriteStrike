// The slam line's look (docs/characters/j-christ.md §9.4): a gold crack on the ground from the
// bite to the head of the line, and a row of light-and-dust bursts racing along it. Render only:
// it reads the line's state each frame and keeps nothing the sim could see.
import * as THREE from 'three';

const GOLD = 0xffd36b;
const SPACING = 1.1;
const BURSTS = 20;
const BURST_LIFE = 0.4;
const CRACK_LIFE = 0.7;
const CRACK_WIDTH = 0.35;
const _dir = new THREE.Vector3();

/** What the effect reads of the line. */
export interface SlamLineView {
  readonly active: boolean;
  readonly origin: THREE.Vector3;
  readonly head: THREE.Vector3;
  readonly travelled: number;
  readonly sinceEnd: number;
}

export class SlamLineFx {
  readonly root = new THREE.Group();
  private readonly crack = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: GOLD, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, toneMapped: false,
    }),
  );
  private readonly bursts: THREE.Mesh[] = [];
  private readonly burstGeometry = new THREE.SphereGeometry(0.35, 8, 6);
  private readonly burstMaterial = new THREE.MeshBasicMaterial({
    color: GOLD, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });

  constructor() {
    this.root.add(this.crack);
    for (let i = 0; i < BURSTS; i++) {
      const burst = new THREE.Mesh(this.burstGeometry, this.burstMaterial.clone());
      burst.visible = false;
      this.bursts.push(burst);
      this.root.add(burst);
    }
    this.root.visible = false;
  }

  update(scene: THREE.Object3D | null, line: SlamLineView, speed: number): void {
    const fade = line.active ? 1 : 1 - line.sinceEnd / CRACK_LIFE;
    this.root.visible = fade > 0 && line.travelled > 0;
    if (!this.root.visible) return;
    if (scene && this.root.parent !== scene) scene.add(this.root);
    _dir.subVectors(line.head, line.origin).setY(0);
    const length = Math.max(_dir.length(), 0.01);
    _dir.divideScalar(length);
    this.crack.position.copy(line.origin).addScaledVector(_dir, length / 2);
    this.crack.position.y = (line.origin.y + line.head.y) / 2 + 0.04;
    this.crack.rotation.y = Math.atan2(-_dir.x, -_dir.z) + Math.PI / 2;
    this.crack.scale.set(length, 1, CRACK_WIDTH * (0.6 + 0.4 * fade));
    (this.crack.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
    for (let i = 0; i < BURSTS; i++) {
      const burst = this.bursts[i]!;
      const along = i * SPACING;
      const age = (line.travelled - along) / Math.max(speed, 1) + (line.active ? 0 : line.sinceEnd);
      burst.visible = along <= line.travelled && age < BURST_LIFE;
      if (!burst.visible) continue;
      const k = age / BURST_LIFE;
      burst.position.copy(line.origin).addScaledVector(_dir, along);
      burst.position.y = THREE.MathUtils.lerp(line.origin.y, line.head.y, length > 0 ? along / length : 0) + 0.2 + 0.7 * k;
      burst.scale.setScalar(0.7 + 1.1 * k);
      (burst.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.crack.geometry.dispose();
    (this.crack.material as THREE.Material).dispose();
    this.burstGeometry.dispose();
    this.burstMaterial.dispose();
    for (const burst of this.bursts) (burst.material as THREE.Material).dispose();
  }
}
