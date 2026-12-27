// Waves and ice as instanced wedges with foam along the lip. Render only.
import { publishInstances } from '../vfx/instances';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial,
  Color, DoubleSide, Quaternion, Vector3,
} from 'three';
import type { WaterTuning } from './tuning';
import { WAVE_SLOTS, type Waves } from './Waves';

const FOAM = 18;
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

/** A swell that steepens to a crest and curls over, deep blue at the foot to pale at the top. */
export function swell(): BufferGeometry {
  // (distance back-to-front, height), along the profile from her side to under the curl.
  const profile = [
    [0.5, 0], [0.28, 0.07], [0.08, 0.2], [-0.12, 0.42], [-0.28, 0.68], [-0.4, 0.9],
    [-0.52, 1], [-0.64, 0.94], [-0.66, 0.78], [-0.56, 0.74], [-0.5, 0.8], [-0.44, 0.6], [-0.42, 0.3], [-0.46, 0],
  ] as const;
  const across = 8;
  const positions: number[] = [];
  const colors: number[] = [];
  const deep = new Color(0x0d4a9e);
  const pale = new Color(0x8fe9ff);
  const shade = new Color();
  const vertex = (i: number, j: number): void => {
    const x = j / across - 0.5;
    const [z, y] = profile[i]!;
    // The crest is ragged, and lower at the two ends.
    const lift = (1 - 0.5 * (2 * x) ** 4) * (1 + 0.14 * Math.sin(j * 2.3));
    positions.push(x, y * lift, z);
    shade.copy(deep).lerp(pale, y ** 1.6);
    colors.push(shade.r, shade.g, shade.b);
  };
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < across; j++) {
      vertex(i, j); vertex(i, j + 1); vertex(i + 1, j + 1);
      vertex(i, j); vertex(i + 1, j + 1); vertex(i + 1, j);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class WaveView {
  readonly root = new Group();
  private readonly water = new InstancedMesh(swell(), new MeshStandardMaterial({
    vertexColors: true, emissive: 0x0a2f66, transparent: true, opacity: 0.82, flatShading: true,
    roughness: 0.3, side: DoubleSide,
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
      const height = t.waveLip * wave.size * sunk * born * ripple;
      turn.setFromAxisAngle(UP, Math.atan2(-wave.dir.x, -wave.dir.z));
      const mesh = frozen ? this.ice : this.water;
      mesh.setMatrixAt(mesh.count++, matrix.compose(wave.position, turn, scale.set(t.waveWidth * wave.size, height, t.waveLength * wave.size)));
      for (let i = 0; i < FOAM; i++) {
        const x = (i + 0.5) / FOAM - 0.5;
        const across = x * t.waveWidth * wave.size;
        // Loose spray flies off the crest of moving water.
        const spray = wave.state === 'moving' && i % 3 === 0 ? (this.time * 2.5 + i * 0.37) % 1 : 0;
        const bob = frozen ? 0 : 0.12 * Math.sin(this.time * 14 + i * 2.1);
        const crest = height * (1 - 0.5 * (2 * x) ** 4);
        place.set(across, crest + bob + spray * height * 0.6,
          -t.waveLength * wave.size * (0.54 + spray * 0.2)).applyQuaternion(turn).add(wave.position);
        const size = (frozen ? 0.14 : 0.3) * sunk * wave.size * (0.6 + 0.6 * ((i * 7) % 4) / 3) * (1 - spray * 0.7);
        this.foam.setMatrixAt(this.foam.count++, matrix.compose(place, turn, scale.setScalar(size)));
      }
    }
    for (const mesh of [this.water, this.ice, this.foam]) publishInstances(mesh);
  }

  dispose(): void {
    for (const mesh of [this.water, this.ice, this.foam]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }
}
