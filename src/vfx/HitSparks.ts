// An additive burst where a hit lands. One instanced mesh, pooled. Render only.
import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { PALETTE } from '../render/atmosphere';
import type { VfxTuning } from './tuning';

const POOL = 192;
/** Fraction of its speed a spark keeps per second, and how fast it falls (art, not tuning). */
const DRAG = 6;
const FALL = 12;
const WIDTH = 0.05;

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _color = new THREE.Color();

export class HitSparks {
  readonly mesh: THREE.InstancedMesh;
  private readonly positions = Array.from({ length: POOL }, () => new THREE.Vector3());
  private readonly velocities = Array.from({ length: POOL }, () => new THREE.Vector3());
  private readonly age = new Float32Array(POOL).fill(Infinity);
  private next = 0;

  constructor(private readonly tuning: VfxTuning, events: EventBus<GameEvents>) {
    const material = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, POOL);
    this.mesh.frustumCulled = false; // instances fly far from the origin
    this.mesh.visible = false;
    for (let i = 0; i < POOL; i++) this.mesh.setMatrixAt(i, _zero);
    events.on('combat:hit', ({ x, y, z, sparkColor }) => this.burst(x, y, z, sparkColor));
  }

  update(frameDt: number): void {
    if (!this.mesh.visible) return;
    const { sparkLife, sparkSize } = this.tuning;
    let alive = false;
    for (let i = 0; i < POOL; i++) {
      const age = (this.age[i] = this.age[i]! + frameDt);
      if (age >= sparkLife) {
        this.mesh.setMatrixAt(i, _zero);
        continue;
      }
      alive = true;
      const v = this.velocities[i]!;
      v.multiplyScalar(Math.exp(-DRAG * frameDt)).y -= FALL * frameDt;
      this.positions[i]!.addScaledVector(v, frameDt);
      const left = 1 - age / sparkLife;
      _quat.setFromUnitVectors(Z_AXIS, _dir.copy(v).normalize());
      _scale.set(WIDTH * left, WIDTH * left, sparkSize * left);
      this.mesh.setMatrixAt(i, _matrix.compose(this.positions[i]!, _quat, _scale));
    }
    this.mesh.visible = alive;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private burst(x: number, y: number, z: number, color: number = PALETTE.spark): void {
    const { sparkCount, sparkSpeed } = this.tuning;
    for (let n = 0; n < sparkCount; n++) {
      const i = this.next;
      this.next = (i + 1) % POOL;
      this.age[i] = 0;
      this.mesh.setColorAt(i, _color.set(color));
      this.positions[i]!.set(x, y, z);
      this.velocities[i]!.randomDirection().multiplyScalar(sparkSpeed * (0.4 + 0.6 * Math.random()));
    }
    if (sparkCount <= 0) return;
    this.mesh.visible = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
