// The air ball, the three rings, the rebuild streams and the closing burst. Render only.
import {
  BoxGeometry, DodecahedronGeometry, Euler, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial,
  Quaternion, SphereGeometry, Vector3,
} from 'three';
import { energyJet, JET_CAPACITY } from '../../../vfx/energyJet';
import { EnergyParticles, noise } from '../../../vfx/EnergyParticles';
import type { AvatarRings } from './AvatarRings';
import { ringPoint } from './ringLayout';
import type { AvatarTuning } from './tuning';

const STRANDS = 900;
const CIRCLES = 18;
const SLOTS = 24;
const MOTES = 90;
const END_TIME = 0.6;

const place = new Vector3();
const ahead = new Vector3();
const along = new Vector3();
const back = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const tip = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();
const FORWARD = new Vector3(0, 0, 1);

export class AvatarView {
  readonly root = new Group();
  private readonly wind = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.4, depthWrite: false }), STRANDS);
  private readonly rocks = new InstancedMesh(new DodecahedronGeometry(0.6, 0),
    new MeshStandardMaterial({ color: 0x9a8468, roughness: 1, flatShading: true }), SLOTS + MOTES);
  private readonly water = new InstancedMesh(new SphereGeometry(0.5, 8, 6), new MeshStandardMaterial({
    color: 0x3fb4ff, emissive: 0x0a3a7a, transparent: true, opacity: 0.85, roughness: 0.2,
  }), SLOTS * 4 + MOTES);
  private readonly flames = new EnergyParticles((SLOTS + 8) * JET_CAPACITY);
  private time = 0;
  /** Seconds into the closing burst, or null. */
  private ending: number | null = null;
  private shown = false;

  constructor() {
    for (const mesh of [this.wind, this.rocks, this.water]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
    this.root.add(this.flames.mesh);
    this.root.visible = false;
  }

  /** `risen` is 0..1 through the opening, or null when the state is off. */
  update(
    rings: AvatarRings, t: AvatarTuning, centre: Vector3, yaw: number, clock: number,
    risen: number | null, dt: number,
  ): void {
    this.time += dt;
    if (risen === null && this.shown) this.ending = 0;
    this.shown = risen !== null;
    if (this.ending !== null) {
      this.ending += dt;
      if (this.ending >= END_TIME) this.ending = null;
    }
    this.root.visible = this.shown || this.ending !== null;
    if (!this.root.visible) return;
    // Inflating as she rises; bursting outward and thinning when it ends.
    const burst = this.ending === null ? 0 : this.ending / END_TIME;
    const open = risen === null ? 1 + burst * 1.6 : risen * risen * (3 - 2 * risen);
    const radius = t.ballRadius * Math.max(0.05, open);
    this.ball(centre, radius, 1 - burst);
    this.ringsAt(rings, t, centre, yaw, clock, radius, open, burst);
    if (rings.rebuilding && this.shown) this.streams(centre, t);
    this.rocks.instanceMatrix.needsUpdate = this.water.instanceMatrix.needsUpdate = true;
    this.flames.flush();
  }

  reset(): void {
    this.shown = false;
    this.ending = null;
    this.root.visible = false;
  }

  dispose(): void {
    for (const mesh of [this.wind, this.rocks, this.water]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    this.flames.dispose();
  }

  /** Wind racing round broken great circles. */
  private ball(centre: Vector3, radius: number, strength: number): void {
    this.wind.count = 0;
    const each = STRANDS / CIRCLES;
    for (let c = 0; c < CIRCLES; c++) {
      tip.setFromEuler(spin.set(noise(c) * Math.PI, noise(c + 40) * Math.PI * 2, noise(c + 80) * Math.PI));
      const rate = (1.2 + noise(c + 7) * 2) * (c % 2 ? 1 : -1);
      for (let i = 0; i < each; i++) {
        // Gaps break each circle into arcs.
        if (noise(c * 61 + Math.floor(i / 6)) < 0.35) continue;
        const angle = (i / each) * Math.PI * 2 + this.time * rate;
        place.set(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(tip);
        along.set(-Math.sin(angle), 0, Math.cos(angle)).applyQuaternion(tip);
        place.multiplyScalar(radius * (0.95 + 0.1 * noise(c * 13 + i))).add(centre);
        turn.setFromUnitVectors(FORWARD, along);
        this.wind.setMatrixAt(this.wind.count++, matrix.compose(place, turn,
          scale.set(0.05 * strength, 0.05 * strength, radius * 0.11 * strength)));
      }
    }
    this.wind.instanceMatrix.needsUpdate = true;
  }

  private ringsAt(
    rings: AvatarRings, t: AvatarTuning, centre: Vector3, yaw: number, clock: number,
    radius: number, open: number, burst: number,
  ): void {
    const full = Math.round(t.segments);
    const size = t.ringBlock * (1 - burst);
    this.rocks.count = this.water.count = 0;
    this.flames.clear(this.time);
    // They spiral out from her hands as they open.
    const swirl = clock + (1 - Math.min(1, open)) * 1.5;
    for (let i = 0; i < Math.floor(rings.left[0]!); i++) {
      ringPoint(place, centre, yaw, radius, 0, i, full, swirl);
      turn.setFromEuler(spin.set(this.time * 2 + i, i * 1.7, this.time + i));
      this.rocks.setMatrixAt(this.rocks.count++, matrix.compose(place, turn, scale.setScalar(size)));
    }
    for (let i = 0; i < Math.floor(rings.left[1]!); i++) {
      // A globe, then a thin stream running on toward the next.
      for (let j = 0; j < 4; j++) {
        ringPoint(place, centre, yaw, radius, 1, i + j * 0.22, full, swirl);
        const wobble = 1 + 0.12 * Math.sin(this.time * 9 + i);
        this.water.setMatrixAt(this.water.count++,
          matrix.compose(place, turn.identity(), scale.setScalar(size * (j === 0 ? wobble : 0.3))));
      }
    }
    // The fire ring draws itself round as she rises.
    for (let i = 0; i < Math.floor(rings.left[2]! * Math.min(1, open)); i++) {
      ringPoint(place, centre, yaw, radius, 2, i, full, swirl);
      ringPoint(ahead, centre, yaw, radius, 2, i + 0.4, full, swirl);
      back.subVectors(place, ahead).normalize();
      energyJet(this.flames, place, back, size * 2.2, size * 0.55, this.time + i * 0.21, false);
    }
  }

  /** Chips, droplets and embers streaming in from well out. */
  private streams(centre: Vector3, t: AvatarTuning): void {
    for (let i = 0; i < MOTES; i++) {
      const k = (noise(i) + this.time * 1.6) % 1;
      const angle = noise(i + 11) * Math.PI * 2;
      const up = noise(i + 23) * 2 - 1;
      const flat = Math.sqrt(1 - up * up);
      back.set(Math.cos(angle) * flat, up, Math.sin(angle) * flat);
      place.copy(centre).addScaledVector(back, t.ballRadius + 6 * (1 - k));
      if (i % 3 === 0) {
        this.rocks.setMatrixAt(this.rocks.count++, matrix.compose(place, turn.identity(), scale.setScalar(0.25)));
      } else if (i % 3 === 1) {
        this.water.setMatrixAt(this.water.count++, matrix.compose(place, turn.identity(), scale.setScalar(0.22)));
      } else if (i < 24) energyJet(this.flames, place, back, 0.9, 0.2, this.time + i, false);
    }
  }
}
