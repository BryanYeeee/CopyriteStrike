// The growth burst (docs/characters/george-pig.md §11.1): green and gold rings and toy-block
// confetti. A small version is the shrink's poof. Pooled, unlit, render only.
import * as THREE from 'three';

const CONFETTI = 28;
const LIFE = 0.9;
const GRAVITY = 12;
const COLORS = [0x4cc46a, 0xffd23f, 0x3f8efc, 0xff6a3d];
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export class TransformBurst {
  readonly root = new THREE.Group();
  private readonly rings: THREE.Mesh[] = [0x4cc46a, 0xffd23f].map((color) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 28),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    this.root.add(ring);
    return ring;
  });
  private readonly confetti = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), CONFETTI,
  );
  private readonly at = Array.from({ length: CONFETTI }, () => new THREE.Vector3());
  private readonly vel = Array.from({ length: CONFETTI }, () => new THREE.Vector3());
  private age = Infinity;
  private size = 1;

  constructor() {
    for (let i = 0; i < CONFETTI; i++) this.confetti.setColorAt(i, _color.setHex(COLORS[i % COLORS.length]!));
    this.confetti.frustumCulled = false;
    this.confetti.count = 0;
    this.root.add(this.confetti);
  }

  /** `size` is the burst's radius in metres; the shrink's poof is a smaller one. */
  burst(at: THREE.Vector3, size: number): void {
    this.age = 0;
    this.size = size;
    for (const ring of this.rings) ring.position.copy(at).y += 0.1;
    for (let i = 0; i < CONFETTI; i++) {
      const angle = i * 2.399;
      this.at[i]!.copy(at).y += size * 0.3;
      const speed = size * (1.5 + (i % 5) * 0.5);
      this.vel[i]!.set(Math.cos(angle) * speed, size * (2 + (i % 4)), Math.sin(angle) * speed);
    }
  }

  update(frameDt: number): void {
    if (this.age >= LIFE) {
      for (const ring of this.rings) ring.visible = false;
      this.confetti.count = 0;
      return;
    }
    this.age += frameDt;
    const k = Math.min(1, this.age / LIFE);
    this.rings.forEach((ring, i) => {
      ring.visible = true;
      ring.scale.setScalar(Math.max(0.01, this.size * (0.3 + 1.4 * k) * (1 + i * 0.35)));
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    });
    let n = 0;
    for (let i = 0; i < CONFETTI; i++) {
      this.vel[i]!.y -= GRAVITY * frameDt;
      this.at[i]!.addScaledVector(this.vel[i]!, frameDt);
      const s = 0.12 * this.size * (1 - k);
      _quat.setFromEuler(_euler.set(this.age * 7 + i, this.age * 5, i));
      this.confetti.setMatrixAt(n++, _matrix.compose(_pos.copy(this.at[i]!), _quat, _scale.set(s, s * 0.6, s)));
    }
    this.confetti.count = n;
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const ring of this.rings) {
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    }
    this.confetti.geometry.dispose();
    (this.confetti.material as THREE.Material).dispose();
    this.confetti.dispose();
  }
}
