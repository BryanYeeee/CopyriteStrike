// The breath streaming in, the cube that builds at her lips, the windbox and its burst. Render only.
import {
  BoxGeometry, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh,
  MeshBasicMaterial, Quaternion, Euler, Vector3,
} from 'three';
import type { Projectiles } from '../../../combat/Projectiles';
import type { Combatant } from '../../../combat/types';
import { noise } from '../../../vfx/EnergyParticles';
import type { AirTuning } from './tuning';

export const BOX_KIND = '4v4t4r.windbox';
const BOXES = 6;
const STREAKS = 90;
const BURSTS = 4;
const SPARKS = 24;
const BURST_TIME = 0.3;

const place = new Vector3();
const scale = new Vector3();
const forward = new Vector3();
const side = new Vector3();
const up = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();
const Z = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);

export class WindboxView {
  readonly root = new Group();
  private readonly cube = new BoxGeometry(1, 1, 1);
  private readonly body = new MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, depthWrite: false });
  private readonly edge = new LineBasicMaterial({ color: 0xffffff });
  private readonly edges = new EdgesGeometry(this.cube);
  private readonly boxes: Mesh[];
  private readonly streaks = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.7, depthWrite: false }),
    STREAKS + BURSTS * SPARKS);
  private readonly bursts = Array.from({ length: BURSTS }, () => ({ at: new Vector3(), size: 0, age: BURST_TIME }));
  private nextBurst = 0;
  private time = 0;

  constructor() {
    this.boxes = Array.from({ length: BOXES + 1 }, () => {
      const mesh = new Mesh(this.cube, this.body);
      mesh.add(new LineSegments(this.edges, this.edge));
      mesh.visible = false;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
      return mesh;
    });
    this.streaks.frustumCulled = false;
    this.streaks.count = 0;
    this.streaks.userData.skipSoulMask = true;
    this.root.add(this.streaks);
  }

  burst(at: Vector3, size: number): void {
    const burst = this.bursts[this.nextBurst]!;
    this.nextBurst = (this.nextBurst + 1) % BURSTS;
    burst.at.copy(at);
    burst.size = size;
    burst.age = 0;
  }

  update(projectiles: Projectiles, self: Combatant, charge: number | null, t: AirTuning, dt: number): void {
    this.time += dt;
    this.streaks.count = 0;
    let used = 0;
    for (const p of projectiles.all) {
      if (!p.alive || p.kind.id !== BOX_KIND || used >= BOXES) continue;
      const box = this.boxes[used++]!;
      box.visible = true;
      box.position.copy(p.position);
      box.setRotationFromEuler(spin.set(p.age * 6, p.age * 2, 0));
      box.scale.setScalar(p.kind.radius * 2);
      forward.copy(p.velocity).normalize();
      turn.setFromUnitVectors(Z, forward);
      for (let i = 0; i < 6; i++) {
        place.set((noise(i + 3) - 0.5) * p.kind.radius * 2.4, (noise(i + 9) - 0.5) * p.kind.radius * 2.4, -0.8 - noise(i))
          .applyQuaternion(turn).add(p.position);
        this.streak(place, turn, 0.04, 1.2);
      }
    }
    for (let i = used; i < this.boxes.length; i++) this.boxes[i]!.visible = false;
    if (charge !== null) this.breathe(self, charge, t);
    for (const burst of this.bursts) {
      if (burst.age >= BURST_TIME) continue;
      burst.age += dt;
      const k = Math.min(1, burst.age / BURST_TIME);
      for (let i = 0; i < SPARKS; i++) {
        forward.set(noise(i) - 0.5, noise(i + 31) - 0.5, noise(i + 67) - 0.5).normalize();
        place.copy(forward).multiplyScalar(burst.size * (0.4 + 1.6 * k)).add(burst.at);
        turn.setFromUnitVectors(Z, forward);
        this.streak(place, turn, 0.09 * (1 - k), burst.size * 0.6 * (1 - k));
      }
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    for (const box of this.boxes) box.visible = false;
    for (const burst of this.bursts) burst.age = BURST_TIME;
    this.streaks.count = 0;
  }

  /** Wind drawn from a cone in front onto her mouth, and the cube it packs into. */
  private breathe(self: Combatant, charge: number, t: AirTuning): void {
    forward.set(-Math.sin(self.facingYaw), 0, -Math.cos(self.facingYaw));
    side.crossVectors(forward, UP);
    up.set(0, 1, 0);
    const mouth = place.copy(self.position).addScaledVector(up, self.height * 0.85).addScaledVector(forward, 0.4);
    const cube = this.boxes[BOXES]!;
    cube.visible = true;
    cube.position.copy(mouth).addScaledVector(forward, 0.45);
    cube.setRotationFromEuler(spin.set(this.time * 5, this.time * 7, 0));
    cube.scale.setScalar(0.2 + 0.3 * charge);
    const spread = Math.tan(((t.inhaleCone / 2) * Math.PI) / 180);
    const x = mouth.x, y = mouth.y, z = mouth.z;
    for (let i = 0; i < STREAKS; i++) {
      // Each runs from far out to her lips, faster as the breath fills.
      const k = 1 - ((this.time * (0.8 + 1.4 * charge) + noise(i)) % 1);
      const far = t.inhaleReach * 0.6 * k;
      const around = noise(i + 17) * Math.PI * 2;
      const out = far * spread * noise(i + 53);
      place.set(x, y, z).addScaledVector(forward, far + 0.3)
        .addScaledVector(side, Math.cos(around) * out).addScaledVector(up, Math.sin(around) * out);
      scale.set(x - place.x, y - place.y, z - place.z).normalize();
      turn.setFromUnitVectors(Z, scale);
      this.streak(place, turn, 0.025 + 0.02 * charge, 0.25 + 0.5 * k);
    }
  }

  private streak(at: Vector3, facing: Quaternion, width: number, length: number): void {
    this.streaks.setMatrixAt(this.streaks.count++, matrix.compose(at, facing, scale.set(width, width, length)));
  }
}
