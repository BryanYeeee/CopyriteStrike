// The red electric guitar (docs/characters/m-man.md §12), built from boxes and slung across his
// hips. It pops in with a twirl. Presentation only.
import * as THREE from 'three';

const TWIRL = 0.25;

export class GuitarView {
  readonly object = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly red = new THREE.MeshStandardMaterial({ color: 0xc8161e, roughness: 0.35 });
  private readonly white = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.6 });
  private readonly wood = new THREE.MeshStandardMaterial({ color: 0x6b4323, roughness: 0.7 });
  private readonly chrome = new THREE.MeshStandardMaterial({ color: 0xd5dbe0, metalness: 0.8, roughness: 0.3 });
  private shown = 0;

  constructor() {
    const box = (mat: THREE.Material, w: number, h: number, depth: number, x: number, y: number, z = 0, tilt = 0) => {
      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.scale.set(w, h, depth);
      mesh.position.set(x, y, z);
      mesh.rotation.z = tilt;
      mesh.castShadow = true;
      this.body.add(mesh);
    };
    // An offset body: two lobes and two horns, the upper one longer.
    box(this.red, 0.3, 0.3, 0.07, 0.14, 0);
    box(this.red, 0.2, 0.24, 0.07, -0.04, -0.02);
    box(this.red, 0.18, 0.07, 0.07, -0.13, 0.11, 0, -0.25);
    box(this.red, 0.11, 0.06, 0.07, -0.1, -0.13, 0, 0.3);
    box(this.white, 0.22, 0.13, 0.012, 0.08, -0.04, -0.042, 0.15);
    box(this.chrome, 0.04, 0.11, 0.025, 0.2, 0, -0.05);
    box(this.wood, 0.56, 0.055, 0.045, -0.38, 0.02, -0.01);
    box(this.red, 0.13, 0.1, 0.045, -0.71, 0.035, -0.01, -0.12);
    for (let i = 0; i < 3; i++) box(this.chrome, 0.018, 0.035, 0.03, -0.68 - i * 0.035, 0.1, -0.01);
    for (const y of [0.008, 0.022, 0.036]) box(this.chrome, 0.9, 0.003, 0.003, -0.24, y, -0.048);
    this.object.add(this.body);
    // Low across his front, the neck up to his left.
    this.object.position.set(0.04, 0.06, -0.24);
    this.object.rotation.z = -0.38;
    this.object.visible = false;
  }

  update(playing: boolean, dt: number): void {
    this.shown = THREE.MathUtils.clamp(this.shown + (playing ? dt : -dt * 2) / TWIRL, 0, 1);
    this.object.visible = this.shown > 0;
    this.body.scale.setScalar(Math.max(1e-3, this.shown * (2 - this.shown)));
    this.body.rotation.z = (1 - this.shown) * Math.PI * 2;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.geometry.dispose();
    for (const material of [this.red, this.white, this.wood, this.chrome]) material.dispose();
  }
}
