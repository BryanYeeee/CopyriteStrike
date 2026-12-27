// The grass sword lashing out (§9.1): a green tendril from the blade's tip that bends, snaps
// straight on contact and springs back, or wraps someone and holds them; and the leaves that
// burst off the tip's crack.
import { Group, MathUtils, Mesh, MeshStandardMaterial, TorusGeometry, Vector3, type Object3D } from 'three';
import { noise } from '../../../vfx/EnergyParticles';
import { SIZE } from '../duo/formation';
import { Motes } from './Motes';
import { Tendril } from './Tendril';

/** Where the blade ends, in the sword's own space (m). */
const TIP = 1.2;
const LEAVES = 18;
const LEAF_TIME = 0.4;
/** Coils round a snared enemy, and how far apart (m). */
const COILS = 4;
const COIL_GAP = 0.2 * SIZE;
const UP = new Vector3(0, 1, 0);
const _dir = new Vector3();
const _side = new Vector3();

export class WhipView {
  private readonly tendril = new Tendril(0x8abe28);
  private readonly leaves = new Motes(LEAVES, 0xa8dc3a, 0.95);
  private readonly coil = new Group();
  private readonly ring = new TorusGeometry(1, 0.11, 6, 18).rotateX(Math.PI / 2);
  readonly meshes: readonly Object3D[] = [this.tendril.mesh, this.leaves.mesh, this.coil];
  /** Wrapped round someone, being taken `from` one place `to` another. */
  private holding = false;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly held = new Vector3();
  private moved = 0;
  private span = 0;
  private time = Infinity;
  private windup = 0;
  private recovery = 0;
  private hand = 1;
  private leafAge = Infinity;
  private readonly crack = new Vector3();

  constructor() {
    const material = new MeshStandardMaterial({ color: 0x66971d, roughness: 0.6 });
    for (let i = 0; i < COILS; i++) {
      const ring = new Mesh(this.ring, material);
      ring.position.y = (i - (COILS - 1) / 2) * COIL_GAP;
      ring.rotation.set(i % 2 ? 0.22 : -0.22, i, 0);
      this.coil.add(ring);
    }
    this.coil.visible = false;
  }

  /** Holds on to someone being moved to a point over `time`. */
  hold(aim: Readonly<Vector3>, x: number, y: number, z: number, time: number, radius: number): void {
    this.from.copy(this.holding ? this.held : aim);
    this.to.set(x, y, z);
    this.moved = 0;
    this.span = time;
    this.holding = true;
    for (const ring of this.coil.children) ring.scale.set(radius * 1.12, 1, radius * 1.12);
  }

  letGo(): void { this.holding = false; }

  start(duration: number, contact: number): void {
    this.time = 0;
    this.windup = duration * contact;
    this.recovery = duration - this.windup;
    this.hand = -this.hand;
  }

  stop(): void {
    this.time = Infinity;
    this.holding = false;
  }

  burst(x: number, y: number, z: number): void {
    this.crack.set(x, y, z);
    this.leafAge = 0;
  }

  /** `aim`: where the lash lands. */
  update(dt: number, blade: Object3D, aim: Readonly<Vector3>): void {
    this.time += dt;
    this.coil.visible = this.holding;
    if (this.holding) this.wrap(dt, blade);
    else this.lash(blade, aim);
    this.leafAge += dt;
    this.leaves.begin();
    if (this.leafAge < LEAF_TIME) this.scatter(this.leafAge / LEAF_TIME);
    this.leaves.end();
  }

  private wrap(dt: number, blade: Object3D): void {
    const { tendril, held } = this;
    this.moved += dt;
    held.lerpVectors(this.from, this.to, this.span > 0 ? Math.min(1, this.moved / this.span) : 1);
    this.coil.position.copy(held);
    const { v0, v1, v2, v3 } = tendril.curve;
    blade.updateWorldMatrix(true, false);
    v0.set(0, TIP, 0).applyMatrix4(blade.matrixWorld);
    v3.copy(held);
    // Taut, with a little sag.
    v1.lerpVectors(v0, v3, 0.33).y -= 0.12 * SIZE;
    v2.lerpVectors(v0, v3, 0.67).y -= 0.12 * SIZE;
    tendril.mesh.visible = true;
    tendril.update(0.05 * SIZE, 0.035 * SIZE);
  }

  private lash(blade: Object3D, aim: Readonly<Vector3>): void {
    const { tendril, time, windup, recovery } = this;
    // Out over the last half of the windup, straight and full length on contact, then back.
    const out = time < windup ? MathUtils.smoothstep(time / windup, 0.45, 1)
      : 1 - MathUtils.smoothstep((time - windup) / recovery, 0.1, 0.75);
    tendril.mesh.visible = time < windup + recovery && out > 0.02;
    if (!tendril.mesh.visible) return;
    const { v0, v1, v2, v3 } = tendril.curve;
    blade.updateWorldMatrix(true, false);
    v0.set(0, TIP, 0).applyMatrix4(blade.matrixWorld);
    _dir.subVectors(aim, v0);
    const length = _dir.length() * out;
    _side.crossVectors(UP, _dir).normalize();
    v3.copy(v0).addScaledVector(_dir, out);
    // The bend starts by the hand and runs to the tip as it straightens.
    const bend = this.hand * length * 0.55 * Math.sin(Math.PI * out) * (time < windup ? 1 : 0.6);
    v1.lerpVectors(v0, v3, 0.33).addScaledVector(_side, bend * (1 - out)).addScaledVector(UP, Math.abs(bend) * 0.4);
    v2.lerpVectors(v0, v3, 0.67).addScaledVector(_side, -bend * out);
    tendril.update(0.05 * SIZE, 0.014 * SIZE);
  }

  private scatter(t: number): void {
    const { crack } = this;
    for (let i = 0; i < LEAVES; i++) {
      const angle = i * 2.4;
      const out = SIZE * (0.4 + 0.9 * noise(i + 3)) * (1 - (1 - t) ** 2);
      this.leaves.add(
        crack.x + Math.cos(angle) * out, crack.y + SIZE * (noise(i + 19) * 1.2 - 0.4) * out - 0.6 * t * t,
        crack.z + Math.sin(angle) * out, SIZE * (0.05 + 0.06 * noise(i + 7)) * (1 - t),
      );
    }
  }

  dispose(): void {
    this.tendril.dispose();
    this.leaves.dispose();
    this.coil.removeFromParent();
    this.ring.dispose();
    ((this.coil.children[0] as Mesh).material as MeshStandardMaterial).dispose();
  }
}
