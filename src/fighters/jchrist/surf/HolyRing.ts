// The holy ring (docs/characters/j-christ.md §8): a flat gold ring at deck height widening to
// 3 m, 12 soft rays fanning along it, a brief white glow under the board and sparkles rising and
// fading over half a second. Render only; one instance, retriggered.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';
import { hash } from '../vfx/puffs';

export const RING_TIME = 0.5;
/** The ring's outer radius when it is done (m). */
export const RING_REACH = 3;
const RAYS = 12;
const SPARKLES = 16;
const INNER = 0.5;
const OUTER = 0.62;
const GOLD = 0xffd966;
const TAU = Math.PI * 2;

const additive = (color: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export class HolyRing {
  readonly root = new THREE.Group();
  /** Seconds since it was set off; past RING_TIME it is over. */
  age = Infinity;
  private readonly ring = new THREE.Mesh(
    new THREE.RingGeometry(INNER, OUTER, 40).rotateX(-Math.PI / 2), additive(GOLD),
  );
  private readonly glow = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), additive(0xffffff));
  private readonly rays: THREE.Mesh[] = [];
  private readonly rayMaterial = additive(0xfff0b0);
  private readonly sparkles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 5, 4), additive(0xfff4c4), SPARKLES);

  constructor() {
    nightSource(this.root, 0xffcb55, 35, 8, this.ring.material).from.y = 0.55;
    // A ray is a thin quad lying flat that starts at the ring and points outward.
    const geometry = new THREE.PlaneGeometry(0.2, 1.4).translate(0, 0.7, 0).rotateX(-Math.PI / 2);
    for (let i = 0; i < RAYS; i++) {
      const ray = new THREE.Mesh(geometry, this.rayMaterial);
      ray.rotation.y = (i / RAYS) * TAU;
      this.rays.push(ray);
      this.root.add(ray);
    }
    this.sparkles.frustumCulled = false;
    this.root.add(this.ring, this.glow, this.sparkles);
    this.root.visible = false;
  }

  /** Sets it off. */
  trigger(): void {
    this.age = 0;
  }

  /** `deck` is the board's centre. */
  update(frameDt: number, deck: THREE.Vector3, scene: THREE.Object3D | null): void {
    if (scene && this.root.parent !== scene) scene.add(this.root);
    if (this.age >= RING_TIME) {
      this.root.visible = false;
      return;
    }
    this.age += frameDt;
    if (this.age >= RING_TIME) {
      this.root.visible = false;
      return;
    }
    const k = this.age / RING_TIME;
    const fade = 1 - k;
    this.root.visible = true;
    this.root.position.copy(deck);
    // The ring widens until its outer edge is at RING_REACH.
    const spread = 1 + k * (RING_REACH / OUTER - 1);
    this.ring.scale.setScalar(spread);
    this.ring.material.opacity = 0.85 * fade;
    const radius = ((INNER + OUTER) / 2) * spread;
    this.rays.forEach((ray, i) => {
      const a = (i / RAYS) * TAU;
      ray.position.set(Math.sin(a) * radius, 0.02, Math.cos(a) * radius);
      ray.scale.set(1, 0.5 + 0.7 * k, 1);
    });
    this.rayMaterial.opacity = 0.45 * fade * fade;
    // White glow under the board: quick.
    this.glow.position.y = -0.06;
    this.glow.scale.setScalar(1.4 + k);
    this.glow.material.opacity = 0.7 * (1 - k) ** 2;
    // Sparkles rise from the ring's neighbourhood and fade.
    for (let i = 0; i < SPARKLES; i++) {
      const a = hash(i, 1) * TAU;
      const r = radius * (0.5 + 0.5 * hash(i, 2));
      _pos.set(Math.sin(a) * r, 0.1 + (0.6 + 1.2 * hash(i, 3)) * k, Math.cos(a) * r);
      _scale.setScalar(Math.max(0.01, fade * (0.8 + hash(i, 4))));
      this.sparkles.setMatrixAt(i, _matrix.compose(_pos, _quat, _scale));
    }
    this.sparkles.instanceMatrix.needsUpdate = true;
    this.sparkles.material.opacity = fade;
  }

  /** Over at once (a respawn). */
  stop(): void {
    this.age = Infinity;
    this.root.visible = false;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.glow.geometry.dispose();
    this.glow.material.dispose();
    this.rays[0]?.geometry.dispose();
    this.rayMaterial.dispose();
    this.sparkles.geometry.dispose();
    this.sparkles.material.dispose();
    this.sparkles.dispose();
  }
}
