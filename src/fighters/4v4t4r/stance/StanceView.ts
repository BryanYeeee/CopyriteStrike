// The tailwind strands, the stone plates with their pebbles, and the armour's landing crack. Render only.
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion,
  Euler, Vector3, type Object3D,
} from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { noise } from '../../../vfx/EnergyParticles';

const STRANDS = 56;
const PEBBLES = 30;
const CRACKS = 18;
const CHUNKS = 24;
const DUST = 36;
const PIECES = 5;
const CRACK_TIME = 2.2;

/** joint, size, offset: rock plates in model space. */
const PLATES = [
  ['hips', [0.62, 0.3, 0.5], [0, 0, 0]],
  ['chest', [0.56, 0.22, 0.44], [0, 0.12, 0]],
  ['upperArmL', [0.26, 0.24, 0.3], [-0.05, -0.02, 0]], ['upperArmR', [0.26, 0.24, 0.3], [0.05, -0.02, 0]],
  ['thighL', [0.34, 0.36, 0.38], [-0.04, -0.2, 0]], ['thighR', [0.34, 0.36, 0.38], [0.04, -0.2, 0]],
  ['shinL', [0.32, 0.42, 0.36], [-0.02, -0.2, -0.02]], ['shinR', [0.32, 0.42, 0.36], [0.02, -0.2, -0.02]],
  ['footL', [0.32, 0.2, 0.46], [0, 0, -0.04]], ['footR', [0.32, 0.2, 0.46], [0, 0, -0.04]],
] as const;

const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();

export class StanceView {
  readonly root = new Group();
  stance: 'air' | 'earth' | null = null;
  private readonly plates: Mesh[] = [];
  private readonly strands = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.65, depthWrite: false }), STRANDS);
  private readonly stones = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: 0x4a3a28, roughness: 1, flatShading: true }), PEBBLES + CRACKS * PIECES + CHUNKS);
  private readonly dust = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xd9c49c, transparent: true, opacity: 0.6, depthWrite: false }), DUST);
  private readonly pebbles = Array.from({ length: PEBBLES }, () => ({ position: new Vector3(), fall: 0, age: 1 }));
  private readonly crack = new Vector3();
  private crackAge = CRACK_TIME;
  private radius = 0;
  private next = 0;
  private shed = 0;
  private time = 0;

  constructor(rig: ProceduralRig) {
    this.root.matrixAutoUpdate = false;
    const rock = [0xb59a6e, 0x7d6748, 0xd0b788];
    PLATES.forEach(([joint, size, at], i) => {
      const mesh = new Mesh(new BoxGeometry(size[0], size[1], size[2]),
        new MeshStandardMaterial({ color: rock[i % 3], roughness: 1, flatShading: true }));
      mesh.position.set(at[0], at[1], at[2]);
      // A shard juts from each plate, away from the body.
      const shard = new Mesh(new BoxGeometry(size[0] * 0.45, size[1] * 0.7, size[2] * 0.45), mesh.material);
      shard.position.set((Math.sign(at[0]) || (i % 2 ? 1 : -1)) * size[0] * 0.5, size[1] * 0.25, size[2] * 0.3);
      shard.rotation.set(0.6, i, Math.PI / 4);
      mesh.add(shard);
      mesh.visible = false;
      this.plates.push(mesh);
      rig.mount(joint, mesh);
    });
    for (const mesh of [this.strands, this.stones, this.dust]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
  }

  private flat = false;

  slam(at: Vector3, radius: number, flat = false): void {
    this.flat = flat;
    this.crack.copy(at);
    this.radius = radius;
    this.crackAge = 0;
  }

  update(figure: Object3D, at: Vector3, speed: number, dt: number): void {
    figure.updateMatrix();
    this.root.matrix.copy(figure.matrix).invert();
    this.root.matrixWorldNeedsUpdate = true;
    this.time += dt;
    for (const plate of this.plates) plate.visible = this.stance === 'earth';
    this.strands.count = 0;
    if (this.stance === 'air') {
      for (let i = 0; i < STRANDS; i++) {
        const angle = this.time * (3 + 2 * noise(i)) + i * 2.4;
        const out = 0.8 + 0.5 * noise(i + 9);
        place.set(Math.cos(angle) * out, 0.2 + 2 * ((noise(i + 21) + this.time * 0.25) % 1), Math.sin(angle) * out).add(at);
        turn.setFromEuler(spin.set(0, -angle, 0.2));
        this.strands.setMatrixAt(this.strands.count++, matrix.compose(place, turn, scale.set(0.045, 0.045, 0.65)));
      }
    }
    this.shed -= dt;
    if (this.stance === 'earth' && speed > 1 && this.shed <= 0) {
      this.shed = 0.07;
      const pebble = this.pebbles[this.next]!;
      this.next = (this.next + 1) % PEBBLES;
      pebble.position.set((noise(this.next) - 0.5) * 0.8, 0.9, (noise(this.next + 7) - 0.5) * 0.8).add(at);
      pebble.fall = 0;
      pebble.age = 0;
    }
    this.stones.count = 0;
    for (const pebble of this.pebbles) {
      if (pebble.age >= 0.5) continue;
      pebble.age += dt;
      pebble.fall += 14 * dt;
      pebble.position.y -= pebble.fall * dt;
      this.stones.setMatrixAt(this.stones.count++,
        matrix.compose(pebble.position, turn.identity(), scale.setScalar(0.11 * (1 - pebble.age / 0.5))));
    }
    this.drawCrack(dt);
    this.dust.instanceMatrix.needsUpdate = this.strands.instanceMatrix.needsUpdate = this.stones.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [...this.plates.flatMap((p) => [p, ...p.children as Mesh[]]), this.strands, this.stones, this.dust]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }

  /** Jagged spokes of broken ground out to the edge of the blow. */
  private drawCrack(dt: number): void {
    this.dust.count = 0;
    if (this.crackAge >= CRACK_TIME) return;
    this.crackAge += dt;
    const k = Math.min(1, this.crackAge / CRACK_TIME);
    const reach = this.radius * Math.min(1, this.crackAge * 8);
    for (let i = 0; i < CRACKS; i++) {
      const angle = (i / CRACKS) * Math.PI * 2;
      for (let j = 0; j < PIECES; j++) {
        const bend = angle + (noise(i * 7 + j) - 0.5) * 0.35;
        const far = (reach * (j + 0.7)) / PIECES;
        place.set(Math.cos(bend) * far, (this.flat ? 0 : 0.05) + (j === PIECES - 1 && !this.flat ? Math.sin(Math.PI * Math.min(1, k * 3)) * 0.6 : 0),
          Math.sin(bend) * far).add(this.crack);
        turn.setFromEuler(spin.set(0, -bend, 0));
        this.stones.setMatrixAt(this.stones.count++, matrix.compose(place, turn,
          scale.set(reach / PIECES * 1.15, (this.flat ? 0.02 : 0.16) * (1 - k * k), 0.45 * Math.max(1, this.radius / 4) * (1 - j / PIECES) * (1 - k * k) + 0.04)));
      }
    }
    if (this.flat) return;
    const t = this.crackAge;
    const grand = Math.max(1, this.radius / 4);
    for (let i = 0; i < CHUNKS; i++) {
      const angle = i * 2.4;
      const far = this.radius * (0.3 + 0.6 * noise(i)) * Math.min(1, 0.4 + t * 2);
      const up = Math.max(0.1, (4 + 5 * noise(i + 3)) * grand * t - 14 * t * t);
      place.set(Math.cos(angle) * far, up, Math.sin(angle) * far).add(this.crack);
      turn.setFromEuler(spin.set(angle + Math.min(t, 0.6) * 6, angle, 0.5));
      this.stones.setMatrixAt(this.stones.count++,
        matrix.compose(place, turn, scale.setScalar((0.2 + 0.3 * noise(i + 11)) * grand * (1 - k * k))));
    }
    const puff = Math.min(1, t / 0.6);
    if (puff >= 1) return;
    for (let i = 0; i < DUST; i++) {
      const angle = (i / DUST) * Math.PI * 2;
      const far = this.radius * (0.3 + puff);
      place.set(Math.cos(angle) * far, 0.3 + puff * 0.8 * noise(i), Math.sin(angle) * far).add(this.crack);
      this.dust.setMatrixAt(this.dust.count++,
        matrix.compose(place, turn.identity(), scale.setScalar((0.4 + noise(i + 5) * 0.5) * grand * (1 - puff))));
    }
  }
}
