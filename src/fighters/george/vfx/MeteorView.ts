// The cookie meteor and its wreckage (docs/characters/george-pig.md §10): a chocolate-chip cookie
// that grows out of crumbs while he casts and then falls, and wedge fragments, crumbs and a dust
// ring at the impact. Render only, pooled.
import * as THREE from 'three';

const DEBRIS = 64;
const DEBRIS_LIFE = 1.1;
const GRAVITY = 18;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const COOKIE = 0xc98a3b;
const CHIP = 0x3a1f10;
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export class MeteorView {
  readonly root = new THREE.Group();
  private readonly cookie = new THREE.Group();
  private readonly debris = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: COOKIE, roughness: 0.9 }),
    DEBRIS,
  );
  private readonly dust = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe8c78a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  private readonly start = new THREE.Vector3();
  private readonly vel = Array.from({ length: DEBRIS }, () => new THREE.Vector3());
  private readonly at = Array.from({ length: DEBRIS }, () => new THREE.Vector3());
  private readonly size = new Float32Array(DEBRIS);
  private readonly age = new Float32Array(DEBRIS).fill(Infinity);
  private dustAge = Infinity;
  private dustRadius = 1;
  private spin = 0;

  constructor() {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.2, 18),
      new THREE.MeshStandardMaterial({ color: COOKIE, roughness: 0.85 }),
    );
    this.cookie.add(body);
    const chipMat = new THREE.MeshStandardMaterial({ color: CHIP, roughness: 0.7 });
    for (let i = 0; i < 7; i++) {
      const chip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), chipMat);
      const a = i * 2.4;
      const r = 0.12 + 0.25 * hash(i, 1);
      chip.position.set(Math.cos(a) * r, 0.09, Math.sin(a) * r);
      chip.scale.y = 0.6;
      this.cookie.add(chip);
    }
    this.cookie.visible = false;
    this.dust.rotation.x = -Math.PI / 2;
    this.dust.visible = false;
    this.debris.frustumCulled = false;
    this.debris.count = 0;
    this.root.add(this.cookie, this.debris, this.dust);
  }

  /**
   * `forming` 0..1 grows it at `from` while he casts; with `falling` it sits at `at` instead.
   * `size` is its diameter in metres. Hidden when neither.
   */
  update(
    frameDt: number, size: number, forming: number, falling: boolean, from: THREE.Vector3,
    at: THREE.Vector3,
  ): void {
    const show = falling || forming > 0;
    this.cookie.visible = show;
    if (show) {
      this.spin += frameDt * 6;
      this.cookie.position.copy(falling ? at : from);
      const s = size * (falling ? 1 : 0.15 + 0.85 * forming);
      this.cookie.scale.setScalar(s);
      this.cookie.rotation.set(0.5 * Math.sin(this.spin * 0.4), this.spin, 0.3);
    }
    this.updateDebris(frameDt);
  }

  /** The wreckage: `fragments` wedges and a spray of crumbs flung out of `point`. */
  burst(point: THREE.Vector3, radius: number, fragments: number): void {
    this.dustAge = 0;
    this.dustRadius = radius;
    this.dust.position.copy(point).y += 0.05;
    for (let i = 0; i < DEBRIS; i++) {
      const fragment = i < fragments;
      const angle = i * 2.399;
      const spread = 3 + 7 * hash(i, 2);
      this.at[i]!.copy(point);
      this.vel[i]!.set(Math.cos(angle) * spread, 5 + 6 * hash(i, 3), Math.sin(angle) * spread);
      this.size[i] = fragment ? 0.35 + 0.25 * hash(i, 4) : 0.08;
      this.age[i] = 0;
    }
    this.start.copy(point);
  }

  private updateDebris(frameDt: number): void {
    let n = 0;
    for (let i = 0; i < DEBRIS; i++) {
      if (this.age[i]! >= DEBRIS_LIFE) continue;
      this.age[i] += frameDt;
      if (this.age[i]! >= DEBRIS_LIFE) continue;
      const v = this.vel[i]!;
      v.y -= GRAVITY * frameDt;
      this.at[i]!.addScaledVector(v, frameDt);
      if (this.at[i]!.y < this.start.y) {
        this.at[i]!.y = this.start.y;
        v.set(0, 0, 0);
      }
      const s = this.size[i]! * Math.min(1, (DEBRIS_LIFE - this.age[i]!) * 3);
      _quat.setFromEuler(_euler.set(this.age[i]! * 6, this.age[i]! * 4 + i, 0));
      this.debris.setMatrixAt(n++, _matrix.compose(_pos.copy(this.at[i]!), _quat, _scale.set(s, s * 0.5, s)));
    }
    this.debris.count = n;
    this.debris.instanceMatrix.needsUpdate = true;
    this.dust.visible = this.dustAge < 0.5;
    if (this.dust.visible) {
      this.dustAge += frameDt;
      const k = this.dustAge / 0.5;
      this.dust.scale.setScalar(Math.max(0.01, this.dustRadius * k));
      (this.dust.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.cookie.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose?.();
      }
    });
    for (const m of [this.debris, this.dust]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.debris.dispose();
  }
}
