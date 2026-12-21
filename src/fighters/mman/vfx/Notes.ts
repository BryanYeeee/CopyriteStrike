// Music notes (docs/characters/m-man.md §12): a burst over a sphere on each beat, and little ones
// circling the heads of the dazed. Held in the figure, placed in world space. Render only.
import * as THREE from 'three';

const BURST = 96;
const DAZED = 24;
const LIFE = 0.8;
const COLOURS = [0xffd23f, 0xff5da2, 0x4fd6ff, 0x8dff6a, 0xb98cff];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const _matrix = new THREE.Matrix4();
const _at = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _inverse = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

interface Note { readonly from: THREE.Vector3; readonly dir: THREE.Vector3; age: number; life: number; reach: number }

const note = (): Note => ({
  from: new THREE.Vector3(), dir: new THREE.Vector3(), age: 0, life: 0, reach: 0,
});

/** A quaver: a tilted head, a stem and a flag. */
function quaver(): THREE.ShapeGeometry {
  const head = new THREE.Shape().absellipse(-0.18, -0.35, 0.24, 0.17, 0, Math.PI * 2, false, 0.4);
  const stem = new THREE.Shape([
    new THREE.Vector2(-0.01, -0.34), new THREE.Vector2(0.07, -0.34),
    new THREE.Vector2(0.07, 0.5), new THREE.Vector2(-0.01, 0.5),
  ]);
  const flag = new THREE.Shape([
    new THREE.Vector2(0.07, 0.5), new THREE.Vector2(0.38, 0.22),
    new THREE.Vector2(0.3, 0.02), new THREE.Vector2(0.07, 0.3),
  ]);
  return new THREE.ShapeGeometry([head, stem, flag], 10);
}

export class Notes {
  private readonly geometry = quaver();
  private readonly material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  private readonly mesh = new THREE.InstancedMesh(this.geometry, this.material, BURST + DAZED);
  private readonly burstNotes = Array.from({ length: BURST }, note);
  private readonly dazeNotes = Array.from({ length: DAZED }, note);
  private nextBurst = 0;
  private nextDaze = 0;
  private turn = 0;
  private live = false;

  constructor() {
    this.mesh.frustumCulled = false;
    const colour = new THREE.Color();
    for (let i = 0; i < BURST + DAZED; i++) this.mesh.setColorAt(i, colour.setHex(COLOURS[i % COLOURS.length]!));
  }

  /** `count` notes out to `reach` from a world point, spread evenly over a sphere. */
  burst(x: number, y: number, z: number, reach: number, count: number): void {
    this.turn += 1;
    for (let i = 0; i < count; i++) {
      const n = this.burstNotes[this.nextBurst]!;
      this.nextBurst = (this.nextBurst + 1) % BURST;
      const height = 1 - (2 * (i + 0.5)) / count;
      const flat = Math.sqrt(1 - height * height);
      const angle = i * GOLDEN + this.turn;
      n.from.set(x, y, z);
      n.dir.set(Math.cos(angle) * flat, height * 0.7, Math.sin(angle) * flat);
      n.age = 0;
      n.life = LIFE;
      n.reach = reach;
    }
    this.live = true;
  }

  /** Three small notes circling a world point for `time`. */
  daze(x: number, y: number, z: number, time: number): void {
    for (let i = 0; i < 3; i++) {
      const n = this.dazeNotes[this.nextDaze]!;
      this.nextDaze = (this.nextDaze + 1) % DAZED;
      n.from.set(x, y, z);
      n.age = 0;
      n.life = time;
      n.reach = i;
    }
    this.live = true;
  }

  update(root: THREE.Object3D, dt: number): void {
    if (!this.live) return;
    if (this.mesh.parent !== root) root.add(this.mesh);
    root.updateWorldMatrix(true, false);
    // The instances are world positions: undo whatever the figure is doing.
    this.mesh.matrix.copy(root.matrixWorld).invert();
    this.mesh.matrixAutoUpdate = false;
    _inverse.identity();
    this.live = false;
    for (let i = 0; i < BURST + DAZED; i++) {
      const dazed = i >= BURST;
      const n = dazed ? this.dazeNotes[i - BURST]! : this.burstNotes[i]!;
      n.age += dt;
      const t = n.life > 0 ? n.age / n.life : 1;
      if (t >= 1) {
        this.mesh.setMatrixAt(i, _matrix.makeScale(0, 0, 0));
        continue;
      }
      this.live = true;
      if (dazed) {
        const angle = n.age * 7 + (n.reach * Math.PI * 2) / 3;
        _at.copy(n.from).add(_scale.set(Math.cos(angle) * 0.45, Math.sin(angle * 2) * 0.07, Math.sin(angle) * 0.45));
        _scale.setScalar(0.22);
      } else {
        _at.copy(n.from).addScaledVector(n.dir, n.reach * t * (2 - t));
        // Fading by shrinking.
        _scale.setScalar(0.5 * Math.min(1, t * 6) * (1 - t * t));
      }
      _quat.setFromAxisAngle(UP, this.turn + i + n.age * 3);
      this.mesh.setMatrixAt(i, _matrix.compose(_at, _quat, _scale));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!this.live) this.mesh.removeFromParent();
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
