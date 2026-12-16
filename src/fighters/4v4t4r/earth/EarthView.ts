// The walls themselves, the dust they shake off and the blocks they break into. Render only.
import { BoxGeometry, Euler, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { noise } from '../../../vfx/EnergyParticles';
import { WallView } from '../vfx/WallView';
import type { EarthTuning } from './tuning';
import type { Wall, Walls } from './Walls';

const CHUNKS = 160;
const DUST = 120;
const CHUNKS_PER_WALL = 28;

interface Bit {
  readonly position: Vector3;
  readonly velocity: Vector3;
  age: number;
  life: number;
  size: number;
}

const bits = (count: number): Bit[] => Array.from({ length: count }, () => ({
  position: new Vector3(), velocity: new Vector3(), age: 1, life: 1, size: 0,
}));
const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();

export class EarthView {
  readonly root = new Group();
  private readonly meshes: WallView[] = [];
  private readonly chunks = bits(CHUNKS);
  private readonly dust = bits(DUST);
  private readonly chunkMesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: 0x7a5033, roughness: 1, flatShading: true }), CHUNKS);
  private readonly dustMesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: 0xc9a67c, transparent: true, opacity: 0.45, depthWrite: false }), DUST);
  private nextChunk = 0;
  private nextDust = 0;
  private time = 0;
  private puffIn = 0;

  constructor() {
    for (const mesh of [this.chunkMesh, this.dustMesh]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
  }

  crumble(wall: Wall, t: EarthTuning): void {
    for (let i = 0; i < CHUNKS_PER_WALL; i++) {
      const bit = this.chunks[this.nextChunk]!;
      this.nextChunk = (this.nextChunk + 1) % CHUNKS;
      bit.position.set(
        (noise(i + 3) - 0.5) * t.wallWidth, (noise(i + 17) - 0.5) * t.wallHeight, (noise(i + 29) - 0.5) * t.wallThickness,
      ).applyQuaternion(wall.rotation).add(wall.position);
      bit.velocity.set((noise(i + 41) - 0.5) * 7, noise(i + 53) * 5, (noise(i + 67) - 0.5) * 7)
        .addScaledVector(wall.velocity, 0.2);
      bit.age = 0;
      bit.life = 1.2;
      bit.size = 0.35 + 0.75 * noise(i + 71);
      if (i % 2 === 0) this.puff(bit.position, 1.4, 0.8);
    }
  }

  update(walls: Walls, dt: number): void {
    this.time += dt;
    this.puffIn -= dt;
    const puffing = this.puffIn <= 0;
    if (puffing) this.puffIn = 0.03;
    const t = walls.tuning;
    walls.all.forEach((wall, i) => {
      let mesh = this.meshes[i];
      if (wall.phase === 'free') {
        if (mesh) mesh.visible = false;
        return;
      }
      if (!mesh) {
        mesh = this.meshes[i] = new WallView();
        this.root.add(mesh);
      }
      mesh.visible = true;
      place.copy(wall.position);
      // It shakes while it works loose.
      if (wall.phase === 'pulling' && wall.age < t.pullWiggle) place.x += 0.08 * Math.sin(this.time * 70);
      mesh.sync(place, wall.rotation, scale.set(t.wallWidth, t.wallHeight, t.wallThickness), wall.health / t.wallHealth);
      if (!puffing || wall.phase === 'standing' || wall.phase === 'carried') return;
      // Dust from its base as it moves.
      const n = Math.floor(this.time * 97 + i * 13);
      place.set((noise(n) - 0.5) * t.wallWidth, -t.wallHeight / 2, (noise(n + 5) - 0.5) * 1.2)
        .applyQuaternion(wall.rotation).add(wall.position);
      if (wall.phase === 'rising' || wall.phase === 'sinking') place.y = wall.ground + 0.2;
      this.puff(place, 1.1, 0.6);
    });
    this.chunkMesh.count = this.fly(this.chunkMesh, this.chunks, dt, 18, false);
    this.dustMesh.count = this.fly(this.dustMesh, this.dust, dt, -0.5, true);
  }

  reset(): void {
    for (const mesh of this.meshes) if (mesh) mesh.visible = false;
    for (const bit of [...this.chunks, ...this.dust]) bit.age = bit.life;
    this.chunkMesh.count = this.dustMesh.count = 0;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh?.dispose();
    for (const mesh of [this.chunkMesh, this.dustMesh]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }

  private puff(at: Vector3, size: number, life: number): void {
    const bit = this.dust[this.nextDust]!;
    this.nextDust = (this.nextDust + 1) % DUST;
    bit.position.copy(at);
    bit.velocity.set((noise(this.nextDust) - 0.5) * 2, 0.6, (noise(this.nextDust + 9) - 0.5) * 2);
    bit.age = 0;
    bit.life = life;
    bit.size = size;
  }

  private fly(mesh: InstancedMesh, list: Bit[], dt: number, gravity: number, grows: boolean): number {
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      const bit = list[i]!;
      if (bit.age >= bit.life) continue;
      bit.age += dt;
      const k = Math.min(1, bit.age / bit.life);
      bit.velocity.y -= gravity * dt;
      bit.position.addScaledVector(bit.velocity, dt);
      turn.setFromEuler(spin.set(bit.age * 5 + i, i, bit.age * 3));
      const size = bit.size * (grows ? (0.5 + k) * (1 - k) * 1.6 : 1 - k * k);
      mesh.setMatrixAt(count++, matrix.compose(bit.position, turn, scale.setScalar(size)));
    }
    mesh.instanceMatrix.needsUpdate = true;
    return count;
  }
}
