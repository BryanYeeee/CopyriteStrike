// The walls themselves, the dust they shake off and the blocks they break into. Render only.
import {
  BoxGeometry, DodecahedronGeometry, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, TorusGeometry,
  Quaternion, Vector3,
} from 'three';
import type { Projectiles } from '../../../combat/Projectiles';
import { noise } from '../../../vfx/EnergyParticles';
import { WallView } from '../vfx/WallView';
import { ROCK_KIND } from './detonation';
import type { EarthTuning } from './tuning';
import type { Wall, Walls } from './Walls';

const CHUNKS = 220;
const DUST = 220;
const CHUNKS_PER_WALL = 28;
const ROCKS = 96;
const FLAMES = 900;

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
  private readonly rockMesh = new InstancedMesh(new DodecahedronGeometry(0.5, 0),
    new MeshStandardMaterial({ color: 0x5c3b26, emissive: 0xff5a10, emissiveIntensity: 0.45, roughness: 1, flatShading: true }), ROCKS);
  private readonly flames = bits(FLAMES);
  private readonly flameMesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.85 }), FLAMES);
  private nextFlame = 0;
  private trailIn = 0;
  private readonly flashMesh = new Mesh(new IcosahedronGeometry(1, 1),
    new MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, depthWrite: false }));
  private readonly wave = new Mesh(new TorusGeometry(1, 0.08, 6, 40),
    new MeshBasicMaterial({ color: 0xffa63a, transparent: true, opacity: 0.9, depthWrite: false }));
  private flashSize = 0;
  private flashAge = 1;
  private nextChunk = 0;
  private nextDust = 0;
  private time = 0;
  private puffIn = 0;

  constructor() {
    this.wave.rotation.x = Math.PI / 2;
    for (const mesh of [this.flashMesh, this.wave]) {
      mesh.visible = false;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
    for (const mesh of [this.chunkMesh, this.dustMesh, this.rockMesh, this.flameMesh]) {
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
        (noise(i + 3) - 0.5) * t.wallWidth, (noise(i + 17) - 0.5) * t.wallHeight * wall.stories, (noise(i + 29) - 0.5) * t.wallThickness,
      ).applyQuaternion(wall.rotation).add(wall.position);
      bit.velocity.set((noise(i + 41) - 0.5) * 7, noise(i + 53) * 5, (noise(i + 67) - 0.5) * 7)
        .addScaledVector(wall.velocity, 0.2);
      bit.age = 0;
      bit.life = 1.2;
      bit.size = 0.35 + 0.75 * noise(i + 71);
      if (i % 2 === 0) this.puff(bit.position, 1.4, 0.8);
    }
  }

  /** A white-hot flash, a ring of fire along the ground, then rolling flame and smoke. */
  explode(at: Vector3, radius: number, boost: number): void {
    this.flashMesh.position.copy(at);
    this.wave.position.copy(at);
    this.wave.position.y = Math.max(0.3, at.y - 4);
    this.flashSize = radius;
    this.flashAge = 0;
    for (let i = 0; i < Math.round(90 * boost); i++) {
      const bit = this.flames[this.nextFlame]!;
      this.nextFlame = (this.nextFlame + 1) % FLAMES;
      place.set(noise(i + 101) - 0.5, noise(i + 211) - 0.35, noise(i + 307) - 0.5).normalize();
      bit.position.copy(at).addScaledVector(place, noise(i) * 2);
      bit.velocity.copy(place).multiplyScalar(radius * (1.2 + 2.4 * noise(i + 401)));
      bit.age = 0;
      bit.life = 0.35 + 0.45 * noise(i + 503);
      bit.size = (0.6 + 1.2 * noise(i + 601)) * boost;
    }
    for (let i = 0; i < 40; i++) {
      place.set((noise(i + 7) - 0.5) * radius, (noise(i + 19) - 0.3) * radius * 0.8, (noise(i + 37) - 0.5) * radius).add(at);
      this.puff(place, (1.6 + 2 * noise(i + 61)) * boost, 1 + noise(i + 83));
    }
  }

  /** Dust and grit thrown out in a ring from her stomping foot. */
  stomp(at: Vector3): void {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const bit = this.chunks[this.nextChunk]!;
      this.nextChunk = (this.nextChunk + 1) % CHUNKS;
      bit.position.set(Math.cos(angle) * 0.7, 0.1, Math.sin(angle) * 0.7).add(at);
      bit.velocity.set(Math.cos(angle) * 4, 3 + 3 * noise(i + 3), Math.sin(angle) * 4);
      bit.age = 0;
      bit.life = 0.6;
      bit.size = 0.15 + 0.3 * noise(i + 9);
      place.set(Math.cos(angle) * 1.6, 0.2, Math.sin(angle) * 1.6).add(at);
      this.puff(place, 1.3, 0.5);
    }
  }

  /** Her flying rocks: tumbling stone, each dragging fire. */
  rocks(projectiles: Projectiles, dt: number): void {
    this.trailIn -= dt;
    const trail = this.trailIn <= 0;
    if (trail) this.trailIn = 0.025;
    let count = 0;
    for (const p of projectiles.all) {
      if (!p.alive || p.kind.id !== ROCK_KIND || count >= ROCKS) continue;
      const i = p.serial % 17;
      turn.setFromEuler(spin.set(p.age * 9 + i, i, p.age * 6));
      this.rockMesh.setMatrixAt(count++, matrix.compose(p.position, turn, scale.setScalar(0.7 + 0.6 * noise(i))));
      if (!trail) continue;
      const bit = this.flames[this.nextFlame]!;
      this.nextFlame = (this.nextFlame + 1) % FLAMES;
      bit.position.copy(p.position);
      bit.velocity.set((noise(this.nextFlame) - 0.5) * 1.5, 1, (noise(this.nextFlame + 5) - 0.5) * 1.5);
      bit.age = 0;
      bit.life = 0.25;
      bit.size = 0.45 + 0.3 * noise(this.nextFlame + 11);
    }
    this.rockMesh.count = count;
    this.rockMesh.instanceMatrix.needsUpdate = true;
    this.flameMesh.count = this.fly(this.flameMesh, this.flames, dt, -2, false);
  }

  update(walls: Walls, dt: number): void {
    this.flashAge = Math.min(1, this.flashAge + dt / 0.28);
    const k = this.flashAge;
    this.flashMesh.visible = this.wave.visible = k < 1;
    this.flashMesh.scale.setScalar(Math.max(0.01, this.flashSize * 0.55 * Math.sin(Math.PI * Math.min(1, 0.2 + k))));
    this.flashMesh.material.opacity = 0.8 * (1 - k);
    this.wave.scale.setScalar(Math.max(0.01, this.flashSize * 1.3 * (1 - (1 - k) ** 2)));
    this.wave.material.opacity = 0.9 * (1 - k);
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
      mesh.sync(place, wall.rotation, scale.set(t.wallWidth, walls.height(wall), t.wallThickness), wall.health / t.wallHealth);
      if (!puffing || wall.phase === 'standing' || wall.phase === 'carried') return;
      // Dust from its base as it moves.
      const n = Math.floor(this.time * 97 + i * 13);
      place.set((noise(n) - 0.5) * t.wallWidth, -walls.height(wall) / 2, (noise(n + 5) - 0.5) * 1.2)
        .applyQuaternion(wall.rotation).add(wall.position);
      if (wall.phase === 'rising' || wall.phase === 'sinking') place.y = wall.ground + 0.2;
      this.puff(place, 1.1, 0.6);
    });
    this.chunkMesh.count = this.fly(this.chunkMesh, this.chunks, dt, 18, false);
    this.dustMesh.count = this.fly(this.dustMesh, this.dust, dt, -0.5, true);
  }

  reset(): void {
    for (const mesh of this.meshes) if (mesh) mesh.visible = false;
    for (const bit of [...this.chunks, ...this.dust, ...this.flames]) bit.age = bit.life;
    this.chunkMesh.count = this.dustMesh.count = this.rockMesh.count = this.flameMesh.count = 0;
    this.flashAge = 1;
    this.flashMesh.visible = this.wave.visible = false;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh?.dispose();
    for (const mesh of [this.flashMesh, this.wave]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const mesh of [this.chunkMesh, this.dustMesh, this.rockMesh, this.flameMesh]) {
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
