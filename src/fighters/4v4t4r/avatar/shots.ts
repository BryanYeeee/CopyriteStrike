// The Avatar's three streams: big shots with long trails that run into one another. Render only.
import { publishInstances } from '../vfx/instances';
import { Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Euler, Vector3 } from 'three';
import { POOL_SIZE, type ProjectileKind, type Projectiles } from '../../../combat/Projectiles';
import { EnergyParticles, noise } from '../../../vfx/EnergyParticles';
import { blockRock } from '../../../vfx/faceted';

/** Longest trail, metres: enough to reach the shot behind. */
const TRAIL = 9;
const BEADS = 36;
const CHIPS = 3;
const PUFF_TIME = 0.3;

const at = new Vector3();
const back = new Vector3();
const side = new Vector3();
const top = new Vector3();
const point = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();
const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

export class AvatarShots {
  readonly root = new Group();
  private readonly particles = new EnergyParticles(POOL_SIZE * 48);
  private readonly rocks = new InstancedMesh(blockRock(),
    new MeshStandardMaterial({ color: 0x8a7a66, roughness: 0.9 }), POOL_SIZE * (1 + CHIPS));
  private readonly puffs = Array.from({ length: 12 }, () => ({ point: new Vector3(), kind: 'wind' as Element, age: PUFF_TIME }));
  private next = 0;
  private time = 0;

  constructor() {
    this.rocks.count = 0;
    this.rocks.frustumCulled = false;
    this.rocks.userData.skipSoulMask = this.particles.mesh.userData.skipSoulMask = true;
    this.root.add(this.rocks, this.particles.mesh);
  }

  /** A burst where a shot ends. */
  impact(where: Vector3, ring: number): void {
    const puff = this.puffs[this.next]!;
    this.next = (this.next + 1) % this.puffs.length;
    puff.point.copy(where);
    puff.kind = ELEMENTS[ring]!;
    puff.age = 0;
  }

  present(projectiles: Projectiles, kinds: readonly ProjectileKind[], alpha: number, dt: number): void {
    this.time += dt;
    this.particles.clear(this.time);
    this.rocks.count = 0;
    for (const p of projectiles.all) {
      const ring = p.alive ? kinds.indexOf(p.kind) : -1;
      if (ring < 0) continue;
      at.lerpVectors(p.previous, p.position, alpha);
      back.copy(p.velocity).normalize().negate();
      side.crossVectors(back, Math.abs(back.y) > 0.95 ? X : UP).normalize();
      top.crossVectors(back, side);
      this.shot(ring, p.kind.radius, Math.min(TRAIL, p.velocity.length() * p.age), p.serial);
    }
    for (const puff of this.puffs) {
      if (puff.age >= PUFF_TIME) continue;
      puff.age += dt;
      const t = Math.min(1, puff.age / PUFF_TIME);
      for (let i = 0; i < 26; i++) {
        point.set(noise(i) - 0.5, noise(i + 31) - 0.5, noise(i + 67) - 0.5).normalize();
        const reach = 0.3 + t * 2.6;
        this.particles.particle(puff.point.x + point.x * reach, puff.point.y + point.y * reach,
          puff.point.z + point.z * reach, 0.6 * (1 - t * 0.6), puff.kind, 1 - t, 1 - t,
          point.x, point.y, point.z);
      }
    }
    this.particles.flush();
    publishInstances(this.rocks);
  }

  reset(): void {
    for (const puff of this.puffs) puff.age = PUFF_TIME;
    this.particles.clear();
    this.rocks.count = 0;
  }

  dispose(): void {
    this.particles.dispose();
    this.rocks.dispose();
    this.rocks.geometry.dispose();
    (this.rocks.material as MeshStandardMaterial).dispose();
  }

  /** A fat head, then a churning tail back along its path. */
  private shot(ring: number, radius: number, length: number, seed: number): void {
    const kind = ELEMENTS[ring]!;
    const rock = ring === 0;
    for (let i = 0; i < BEADS; i++) {
      const t = i / BEADS;
      const angle = t * 14 - this.time * 18 + seed + i % 2 * Math.PI;
      const swirl = radius * (0.25 + t * 0.6);
      point.copy(at).addScaledVector(back, length * t)
        .addScaledVector(side, Math.cos(angle) * swirl).addScaledVector(top, Math.sin(angle) * swirl);
      const size = radius * (rock ? 0.55 : 1.15) * (1 - t * 0.75);
      this.particles.particle(point.x, point.y, point.z, size, kind, 1 - t, (rock ? 0.45 : 0.9) * (1 - t * t),
        back.x, back.y, back.z);
    }
    if (rock) {
      for (let i = 0; i <= CHIPS; i++) {
        const t = i / (CHIPS + 1);
        point.copy(at).addScaledVector(back, length * t * 0.7)
          .addScaledVector(side, (noise(seed + i) - 0.5) * radius * 2 * t)
          .addScaledVector(top, (noise(seed + i + 9) - 0.5) * radius * 2 * t);
        turn.setFromEuler(spin.set(this.time * 9 + i, seed + i, this.time * 6));
        this.rocks.setMatrixAt(this.rocks.count++,
          matrix.compose(point, turn, scale.setScalar(radius * (i === 0 ? 1.3 : 0.55 * (1 - t * 0.5)))));
      }
    } else {
      this.particles.particle(at.x, at.y, at.z, radius * 1.7, kind, 1, 0.95, back.x, back.y, back.z);
    }
  }
}

type Element = 'wind' | 'water' | 'fire';
/** What each ring's shot is made of: rock dust, water, fire. */
const ELEMENTS: readonly Element[] = ['wind', 'water', 'fire'];
