// A pair of feathered wings for the cloud jump (docs/characters/j-christ.md §4.3). Each is a
// shoulder-elbow-wrist chain computed per frame; three rows of instanced feather quads hang
// off it, and a few loose feathers drift down. One pair, pooled, presentation only.
import * as THREE from 'three';
import { clamp } from '../../../core/math';
import type { WingsTuning } from './rideTuning';

const ROWS = [
  { count: 6, length: 0.38, width: 0.2, from: 0.05, to: 0.55, fan: [1.25, 1.15] },
  { count: 7, length: 0.62, width: 0.22, from: 0.15, to: 0.7, fan: [1.2, 0.9] },
  { count: 6, length: 0.95, width: 0.2, from: 0.72, to: 1.0, fan: [0.75, 0.2] },
] as const;
const PER_WING = ROWS.reduce((n, r) => n + r.count, 0);
const MAX_LOOSE = 16;
const GOLD = new THREE.Color(0xf2c14e);
const WHITE = new THREE.Color(0xffffff);
const BACK = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _f = new THREE.Vector3();
const _n = new THREE.Vector3();
const _x = new THREE.Vector3();
const _e = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _frame = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const BONE = new THREE.BoxGeometry(1, 1, 1);
const BONE_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xf5ead0 });
const _eul = new THREE.Euler();
const DIRS = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const JOINTS = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const SEG = [0.38, 0.34, 0.28];

/** The wing's pose over its life: how open it is, and the flap angle (rad, + is up). */
export function wingMotion(t: number, flaps: number, lag = 0): { open: number; flap: number } {
  const u = clamp(t - lag * 0.08, 0, 1);
  const open = Math.min(1, u / 0.15, (1 - u) / 0.25);
  const body = clamp((u - 0.15) / 0.6, 0, 1);
  // Starts up, strokes down on the jump tick, and again for each flap after.
  const flap = u < 0.15 ? 1.0 : 0.15 + 0.85 * Math.cos(body * flaps * Math.PI * 2);
  return { open: Math.max(0, open), flap: flap * 0.9 - 0.15 };
}

const BOB_PERIOD = 2.4;
const BOB_AMP = 0.22;

interface Loose { age: number; x: number; y: number; z: number; vx: number; vz: number; spin: number }

export class Wings {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh;
  private readonly loose: THREE.InstancedMesh;
  /** The three bones of each wing, so the feathers hang off something. */
  private readonly bones: THREE.InstancedMesh;
  private readonly drift: Loose[] = Array.from({ length: MAX_LOOSE }, () => ({
    age: Infinity, x: 0, y: 0, z: 0, vx: 0, vz: 0, spin: 0,
  }));
  private readonly geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private readonly material = new THREE.MeshBasicMaterial({
    color: 0xffffff, side: THREE.DoubleSide, transparent: true, depthWrite: false,
  });
  private time = Infinity;
  private fired = false;
  private perpetual = false;
  private cycle = 0;
  /** While held: seconds into a flap burst (a jump), Infinity when only bobbing. */
  private burst = Infinity;
  /** 1 for a full flap, less for the idle bob. */
  private amp = 1;
  /** Visible feathers: 2 wings, then the loose ones. */
  active = false;

  constructor(private readonly tuning: WingsTuning) {
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, PER_WING * 2);
    this.loose = new THREE.InstancedMesh(this.geometry, this.material, MAX_LOOSE);
    this.bones = new THREE.InstancedMesh(BONE, BONE_MATERIAL, 6);
    for (const m of [this.mesh, this.loose, this.bones]) m.frustumCulled = false;
    this.bones.count = 0;
    let i = 0;
    for (let w = 0; w < 2; w++) {
      for (const row of ROWS) {
        for (let k = 0; k < row.count; k++) {
          this.mesh.setColorAt(i++, row === ROWS[2] && k >= row.count - 3 ? GOLD : WHITE);
        }
      }
    }
    for (let k = 0; k < MAX_LOOSE; k++) this.loose.setColorAt(k, WHITE);
    this.mesh.count = 0;
    this.loose.count = 0;
    this.root.add(this.mesh, this.loose, this.bones);
    this.root.visible = false;
  }

  /** Surf mode: the wings stay out and keep flapping until released, then fold away. */
  hold(on: boolean): void {
    if (on === this.perpetual) return;
    this.perpetual = on;
    if (on) {
      this.fired = true; // no feather burst on every mount
      this.burst = Infinity;
    }
    else this.time = this.tuning.wingTime; // fold out through the fade
  }

  /** The cloud jump's lift: unfold and flap. */
  play(): void {
    if (this.perpetual) {
      this.burst = 0; // riding: a real flap, then back to the gentle bob
      return;
    }
    this.time = 0;
    this.fired = false;
  }

  get playing(): boolean {
    return this.perpetual || this.time < this.tuning.wingTime + this.tuning.wingFold;
  }

  /**
   * `origin` is between his shoulder blades, `frame` his body's orientation and `size` his scale.
   * Wings open toward ±x and trail behind (+z).
   */
  update(dt: number, origin: THREE.Vector3, frame: THREE.Quaternion, size: number): void {
    const t = this.tuning;
    const looseLeft = this.drift.some((l) => l.age < 1.4);
    this.active = this.playing || looseLeft;
    this.root.visible = this.active;
    if (!this.active) return;
    const total = t.wingTime;
    if (this.perpetual) {
      // Wide open. Bobbing gently while idle; a jump flaps for real.
      this.burst += dt;
      const flapping = this.burst < total;
      this.amp = flapping ? 1 : BOB_AMP;
      this.cycle = flapping ? this.burst / total : (this.cycle + dt / BOB_PERIOD) % 1;
      this.time = total * (0.15 + 0.6 * this.cycle);
    } else {
      this.time += dt;
      this.amp = 1;
    }
    const k = this.time / total;
    const fade = this.time <= total ? 1 : Math.max(0, 1 - (this.time - total) / Math.max(t.wingFold, 1e-3));
    this.material.opacity = fade;
    _frame.copy(frame);
    let n = 0;
    this.bones.count = 0;
    if (this.playing) {
      for (const side of [-1, 1]) n = this.drawWing(side, k, size, origin, n);
      this.bones.instanceMatrix.needsUpdate = true;
      if (!this.fired && k > 0.1) this.spawnLoose(origin, size);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.drawLoose(dt, size);
  }

  private drawWing(side: number, k: number, size: number, origin: THREE.Vector3, n: number): number {
    const span = (this.tuning.wingSpan / 2) * size;
    // Three joints, each lagging the one before it.
    for (let j = 0; j < 3; j++) {
      const { open, flap } = wingMotion(k, this.tuning.wingFlaps, j);
      const az = open * (1.25 - 0.1 * j);
      const calm = flap * this.amp + (1 - this.amp) * 0.1;
      const el = calm * (1 - 0.25 * j) - 0.12 * j * open;
      DIRS[j]!.set(
        side * Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el) * 0.9 + (1 - open) * 0.3,
      ).normalize().applyQuaternion(_frame);
    }
    const dirs = DIRS;
    const joints = JOINTS;
    joints[0]!.copy(origin).addScaledVector(_x.set(side * 0.06, 0, 0).applyQuaternion(_frame), size);
    for (let j = 0; j < 3; j++) joints[j + 1]!.copy(joints[j]!).addScaledVector(dirs[j]!, SEG[j]! * span / 0.5);
    for (let j = 0; j < 3; j++) {
      _c.subVectors(joints[j + 1]!, joints[j]!);
      _f.copy(_c).multiplyScalar(0.5).add(joints[j]!);
      _q.setFromUnitVectors(UP, _d.copy(_c).normalize());
      this.bones.setMatrixAt(this.bones.count++, _m.compose(_f, _q, _s.set(0.05 * size * (1 - j * 0.2), _c.length(), 0.05 * size * (1 - j * 0.2))));
    }
    BACK.set(0, 0, 1).applyQuaternion(_frame);
    for (const row of ROWS) {
      for (let i = 0; i < row.count; i++) {
        const u = row.from + (row.to - row.from) * (row.count > 1 ? i / (row.count - 1) : 0);
        const seg = Math.min(2, Math.floor(u * 3));
        const local = u * 3 - seg;
        _c.lerpVectors(joints[seg]!, joints[seg + 1]!, clamp(local, 0, 1));
        _d.copy(dirs[seg]!);
        const psi = row.fan[0] + (row.fan[1] - row.fan[0]) * (row.count > 1 ? i / (row.count - 1) : 0);
        // Trailing direction: back and a little down, made square with the chain.
        _e.copy(BACK).addScaledVector(_n.set(0, -0.3, 0), 1);
        _e.addScaledVector(_d, -_e.dot(_d)).normalize();
        _f.copy(_d).multiplyScalar(Math.cos(psi)).addScaledVector(_e, Math.sin(psi)).normalize();
        _n.crossVectors(_d, _e).normalize(); // the wing's face
        _x.crossVectors(_f, _n).normalize();
        _m.makeBasis(_x, _f, _n);
        _q.setFromRotationMatrix(_m);
        const open = wingMotion(k, this.tuning.wingFlaps, seg).open;
        const grow = Math.max(0.001, open) * size;
        this.mesh.setMatrixAt(n++, _m.compose(_c, _q, _s.set(row.width * grow, row.length * grow, 1)));
      }
    }
    return n;
  }

  private spawnLoose(origin: THREE.Vector3, size: number): void {
    this.fired = true;
    const count = Math.min(this.tuning.wingFeathers, MAX_LOOSE, 8);
    for (let i = 0; i < count; i++) {
      const l = this.drift[i]!;
      const side = i % 2 ? 1 : -1;
      l.age = 0;
      l.x = origin.x + side * (0.3 + 0.15 * i) * size;
      l.y = origin.y + 0.1 * (i % 3) * size;
      l.z = origin.z + 0.1 * i * size;
      l.vx = side * 0.25;
      l.vz = 0.2;
      l.spin = i * 1.3;
    }
  }

  private drawLoose(dt: number, size: number): void {
    let n = 0;
    for (const l of this.drift) {
      l.age += dt;
      if (l.age > 1.4) continue;
      const sway = Math.sin(l.age * 4 + l.spin) * 0.25;
      _a.set(l.x + (l.vx + sway) * l.age, l.y - 0.9 * l.age * size, l.z + l.vz * l.age);
      _q.setFromEuler(_eul.set(0, l.spin + l.age * 2, 0.6 * Math.sin(l.age * 5 + l.spin)));
      const life = 1 - l.age / 1.4;
      this.loose.setMatrixAt(n++, _m.compose(_a, _q, _s.set(0.1 * size * life, 0.3 * size * life, 1)));
    }
    this.loose.count = n;
    this.loose.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.dispose();
    this.loose.dispose();
    this.bones.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
