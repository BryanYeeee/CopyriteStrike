// Waves and ice as instanced wedges with foam along the lip. Render only.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial,
  Quaternion, Vector3,
} from 'three';
import type { WaterTuning } from './tuning';
import { WAVE_SLOTS, type Waves } from './Waves';

const FOAM = 6;
const UP = new Vector3(0, 1, 0);
const turn = new Quaternion();
const place = new Vector3();
const scale = new Vector3();
const matrix = new Matrix4();

/** One wide, one long, one high: nothing at +Z, the lip at -Z. */
function wedge(): BufferGeometry {
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [-0.5, 0, -0.5], d = [0.5, 0, -0.5];
  const e = [-0.5, 1, -0.5], f = [0.5, 1, -0.5];
  const faces = [a, b, f, a, f, e, c, e, f, c, f, d, a, e, c, b, d, f, a, c, d, a, d, b];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(faces.flat()), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class WaveView {
  readonly root = new Group();
  private readonly water = new InstancedMesh(wedge(), new MeshStandardMaterial({
    color: 0x1f6fd1, emissive: 0x0a2f66, transparent: true, opacity: 0.72, flatShading: true, depthWrite: false,
  }), WAVE_SLOTS);
  private readonly ice = new InstancedMesh(wedge(), new MeshStandardMaterial({
    color: 0xd8f6ff, emissive: 0x3a6d88, transparent: true, opacity: 0.88, flatShading: true, roughness: 0.25,
  }), WAVE_SLOTS);
  private readonly foam = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({
    color: 0xeaffff, emissive: 0x5fd8ff, emissiveIntensity: 0.4, flatShading: true,
  }), WAVE_SLOTS * FOAM);
  private time = 0;

  constructor() {
    for (const mesh of [this.water, this.ice, this.foam]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
  }

  update(waves: Waves, t: WaterTuning, dt: number): void {
    this.time += dt;
    this.water.count = this.ice.count = this.foam.count = 0;
    for (const wave of waves.all) {
      if (wave.state === 'free') continue;
      const frozen = wave.state === 'ice';
      const sunk = wave.state === 'draining' ? Math.max(0.02, 1 - wave.age / t.waveDrain) : 1;
      // It rises out of the ground at birth and ripples while it is water.
      const born = wave.state === 'moving' ? Math.min(1, 0.3 + wave.age * 6) : 1;
      const ripple = frozen ? 1 : 1 + 0.08 * Math.sin(this.time * 11 + wave.serial * 2);
      const height = t.waveLip * sunk * born * ripple;
      turn.setFromAxisAngle(UP, Math.atan2(-wave.dir.x, -wave.dir.z));
      const mesh = frozen ? this.ice : this.water;
      mesh.setMatrixAt(mesh.count++, matrix.compose(wave.position, turn, scale.set(t.waveWidth, height, t.waveLength)));
      for (let i = 0; i < FOAM; i++) {
        const across = ((i + 0.5) / FOAM - 0.5) * t.waveWidth;
        const bob = frozen ? 0 : 0.1 * Math.sin(this.time * 14 + i * 2.1);
        place.set(across, height + bob, -t.waveLength / 2).applyQuaternion(turn).add(wave.position);
        const size = (frozen ? 0.16 : 0.26) * sunk * (0.8 + 0.4 * ((i * 7) % 3) / 2);
        this.foam.setMatrixAt(this.foam.count++, matrix.compose(place, turn, scale.setScalar(size)));
      }
    }
    for (const mesh of [this.water, this.ice, this.foam]) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.water, this.ice, this.foam]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }
}
