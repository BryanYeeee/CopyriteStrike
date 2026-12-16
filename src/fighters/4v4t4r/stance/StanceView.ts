// The tailwind strands, the stone plates with their pebbles, and the armour's landing crack. Render only.
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion,
  Euler, Vector3,
} from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { noise } from '../../../vfx/EnergyParticles';

const STRANDS = 48;
const PEBBLES = 30;
const CRACKS = 14;
const PIECES = 5;
const CRACK_TIME = 1.2;

/** joint, size, offset: rock plates in model space. */
const PLATES = [
  ['hips', [0.46, 0.2, 0.34], [0, 0, 0]],
  ['thighL', [0.24, 0.3, 0.26], [-0.02, -0.2, 0]], ['thighR', [0.24, 0.3, 0.26], [0.02, -0.2, 0]],
  ['shinL', [0.22, 0.34, 0.24], [0, -0.2, -0.02]], ['shinR', [0.22, 0.34, 0.24], [0, -0.2, -0.02]],
  ['footL', [0.22, 0.13, 0.32], [0, 0, -0.03]], ['footR', [0.22, 0.13, 0.32], [0, 0, -0.03]],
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
    new MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.55, depthWrite: false }), STRANDS);
  private readonly stones = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: 0x8a7a66, roughness: 1, flatShading: true }), PEBBLES + CRACKS * PIECES);
  private readonly pebbles = Array.from({ length: PEBBLES }, () => ({ position: new Vector3(), fall: 0, age: 1 }));
  private readonly crack = new Vector3();
  private crackAge = CRACK_TIME;
  private radius = 0;
  private next = 0;
  private shed = 0;
  private time = 0;

  constructor(rig: ProceduralRig) {
    const rock = [0x8a7a66, 0x6d5d4b, 0x9b8a72];
    PLATES.forEach(([joint, size, at], i) => {
      const mesh = new Mesh(new BoxGeometry(size[0], size[1], size[2]),
        new MeshStandardMaterial({ color: rock[i % 3], roughness: 1, flatShading: true }));
      mesh.position.set(at[0], at[1], at[2]);
      mesh.visible = false;
      this.plates.push(mesh);
      rig.mount(joint, mesh);
    });
    for (const mesh of [this.strands, this.stones]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
  }

  slam(at: Vector3, radius: number): void {
    this.crack.copy(at);
    this.radius = radius;
    this.crackAge = 0;
  }

  update(at: Vector3, speed: number, dt: number): void {
    this.time += dt;
    for (const plate of this.plates) plate.visible = this.stance === 'earth';
    this.strands.count = 0;
    if (this.stance === 'air') {
      for (let i = 0; i < STRANDS; i++) {
        const angle = this.time * (3 + 2 * noise(i)) + i * 2.4;
        const out = 0.8 + 0.5 * noise(i + 9);
        place.set(Math.cos(angle) * out, 0.2 + 2 * ((noise(i + 21) + this.time * 0.25) % 1), Math.sin(angle) * out).add(at);
        turn.setFromEuler(spin.set(0, -angle, 0.2));
        this.strands.setMatrixAt(this.strands.count++, matrix.compose(place, turn, scale.set(0.03, 0.03, 0.5)));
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
    this.strands.instanceMatrix.needsUpdate = this.stones.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [...this.plates, this.strands, this.stones]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }

  /** Jagged spokes of broken ground out to the edge of the blow. */
  private drawCrack(dt: number): void {
    if (this.crackAge >= CRACK_TIME) return;
    this.crackAge += dt;
    const k = Math.min(1, this.crackAge / CRACK_TIME);
    const reach = this.radius * Math.min(1, this.crackAge * 8);
    for (let i = 0; i < CRACKS; i++) {
      const angle = (i / CRACKS) * Math.PI * 2;
      for (let j = 0; j < PIECES; j++) {
        const bend = angle + (noise(i * 7 + j) - 0.5) * 0.35;
        const far = (reach * (j + 0.7)) / PIECES;
        place.set(Math.cos(bend) * far, 0.05 + (j === PIECES - 1 ? Math.sin(Math.PI * Math.min(1, k * 3)) * 0.6 : 0),
          Math.sin(bend) * far).add(this.crack);
        turn.setFromEuler(spin.set(0, -bend, 0));
        this.stones.setMatrixAt(this.stones.count++, matrix.compose(place, turn,
          scale.set(reach / PIECES, 0.12 * (1 - k * k), 0.22 * (1 - j / PIECES) * (1 - k * k) + 0.02)));
      }
    }
  }
}
