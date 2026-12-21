// Impacts (docs/characters/m-man.md §10.1, §11.1): a flat shock ring, dust round it and a flash,
// plus the vapour cone that trails a dive. Held in the figure, placed in world space.
import * as THREE from 'three';

const LIFE = 0.55;
const PUFFS = 18;
const UP = new THREE.Vector3(0, 1, 0);
const _inverse = new THREE.Quaternion();
const _at = new THREE.Vector3();

export class Shockwave {
  private readonly geometries = [
    new THREE.TorusGeometry(1, 0.05, 6, 48).rotateX(Math.PI / 2),
    new THREE.SphereGeometry(1, 12, 10),
    new THREE.ConeGeometry(0.8, 2.6, 16, 1, true),
  ] as const;
  private readonly materials = [0xfff2d0, 0xd8c6a8, 0xffffff, 0xdfefff].map((color, i) =>
    new THREE.MeshBasicMaterial({
      color, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: i === 1 ? THREE.NormalBlending : THREE.AdditiveBlending,
    }));
  private readonly ring = new THREE.Mesh(this.geometries[0], this.materials[0]!);
  private readonly puffs = Array.from({ length: PUFFS }, () => new THREE.Mesh(this.geometries[1], this.materials[1]!));
  private readonly flash = new THREE.Mesh(this.geometries[1], this.materials[2]!);
  private readonly cone = new THREE.Mesh(this.geometries[2], this.materials[3]!);
  private readonly group = new THREE.Group();
  private readonly centre = new THREE.Vector3();
  private radius = 0;
  private age = Infinity;

  constructor() {
    this.group.add(this.ring, this.flash, ...this.puffs);
  }

  /** A shock of this `radius` about a world point. */
  burst(x: number, y: number, z: number, radius: number): void {
    this.centre.set(x, y, z);
    this.radius = radius;
    this.age = 0;
  }

  /** `diving` shows the cone above him. */
  update(root: THREE.Object3D, diving: boolean, position: THREE.Vector3, dt: number): void {
    root.updateWorldMatrix(true, false);
    const scale = root.scale.x || 1;
    _inverse.copy(root.quaternion).invert();
    if (diving) {
      if (this.cone.parent !== root) root.add(this.cone);
      root.worldToLocal(this.cone.position.copy(position).addScaledVector(UP, 2.4));
      this.cone.quaternion.copy(_inverse);
      this.cone.scale.setScalar(1 / scale);
      this.materials[3]!.opacity = 0.22;
    } else this.cone.removeFromParent();
    this.age += dt;
    if (this.age >= LIFE) {
      this.group.removeFromParent();
      return;
    }
    if (this.group.parent !== root) root.add(this.group);
    const t = this.age / LIFE;
    const grow = this.radius * t * (2 - t);
    // The group sits at the centre, level with the world.
    root.worldToLocal(this.group.position.copy(_at.copy(this.centre)));
    this.group.quaternion.copy(_inverse);
    this.group.scale.setScalar(1 / scale);
    this.ring.scale.set(Math.max(0.01, grow), 1, Math.max(0.01, grow));
    this.puffs.forEach((puff, i) => {
      const angle = (i / PUFFS) * Math.PI * 2;
      puff.position.set(Math.cos(angle) * grow * 0.85, 0.15 + t * (0.4 + (i % 3) * 0.3), Math.sin(angle) * grow * 0.85);
      puff.scale.setScalar(0.2 + 0.5 * t);
    });
    this.flash.scale.setScalar(this.radius * 0.35 * Math.max(0.01, 1 - t * 2.5));
    this.materials[0]!.opacity = 0.8 * (1 - t);
    this.materials[1]!.opacity = 0.45 * (1 - t);
    this.materials[2]!.opacity = Math.max(0, 0.8 - t * 2);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.cone.removeFromParent();
    for (const item of [...this.geometries, ...this.materials]) item.dispose();
  }
}
