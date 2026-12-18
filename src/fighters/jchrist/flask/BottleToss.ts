// The Water to Wine toss, drawn (docs/characters/j-christ.md §5.2): the bottle flies up out of
// his hand, he claps above his head, the bottle swaps model at the clap, and he catches it.
// The bottle's path is a pure function of the toss time. Presentation only.
import * as THREE from 'three';
import type { JChristProps } from '../JChristProps';

/** Fractions of the toss: the flick lets go, the clap, the catch. */
export const RELEASE_AT = 0.1;
export const CLAP_AT = 0.45;
export const CATCH_AT = 0.85;
/** How far above his hand the bottle peaks (m at model size): about 1.2 m over his head. */
const APEX = 2.1;
const SPARKS = 10;
const SPARK_TIME = 0.4;

/** Height above the hand at toss time `t` (0..1): 0 until the flick, a parabola, 0 again at the catch. */
export function tossHeight(t: number): number {
  if (t <= RELEASE_AT || t >= CATCH_AT) return 0;
  const s = (t - RELEASE_AT) / (CATCH_AT - RELEASE_AT);
  return 4 * APEX * s * (1 - s);
}

/** End-over-end turns, two of them, between the flick and the catch. */
export function tossTurn(t: number): number {
  const s = Math.min(1, Math.max(0, (t - RELEASE_AT) / (CATCH_AT - RELEASE_AT)));
  return s * Math.PI * 4;
}

const AXIS = new THREE.Vector3(1, 0, 0);
const _hand = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();

export class BottleToss {
  readonly root = new THREE.Group();
  private readonly sparks = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffd36a }), SPARKS,
  );
  private time = 0;
  private duration = 0;
  private hasBottle = false;
  private clapped = false;
  private caught = false;
  private sparkAge = Infinity;
  private readonly clapAt = new THREE.Vector3();

  constructor() {
    this.sparks.frustumCulled = false;
    this.sparks.count = 0;
    this.root.add(this.sparks);
  }

  get active(): boolean {
    return this.duration > 0 && this.time < this.duration;
  }

  /** `hasBottle` false is the clap-only case: nothing is in his hand to toss. */
  start(duration: number, hasBottle: boolean, props: JChristProps): void {
    this.time = 0;
    this.duration = duration;
    this.hasBottle = hasBottle;
    this.clapped = this.caught = false;
    if (hasBottle) props.flask.prop.free(0.05);
  }

  /** A launch, roll or Breakdance: the bottle snaps back to his hand with the usual blend. */
  cancel(props: JChristProps): void {
    if (!this.active) return;
    this.duration = 0;
    if (this.hasBottle && !this.caught) props.holdFlask(0.12);
  }

  /** `handR` and `handL` are world sockets; `size` his model scale. */
  update(dt: number, props: JChristProps, handR: THREE.Vector3, handL: THREE.Vector3, size: number): void {
    this.drawSparks(dt);
    if (!this.active) return;
    this.time += dt;
    const t = Math.min(1, this.time / this.duration);
    if (!this.clapped && t >= CLAP_AT) {
      this.clapped = true;
      this.clapAt.lerpVectors(handL, handR, 0.5);
      this.sparkAge = 0;
      if (this.hasBottle) props.flask.sparkle();
    }
    if (this.hasBottle && !this.caught) {
      if (t >= CATCH_AT) {
        this.caught = true;
        props.holdFlask(0.12);
      } else {
        _hand.copy(handR);
        _pos.set(_hand.x, _hand.y - 0.1 * size + tossHeight(t) * size, _hand.z);
        _quat.setFromAxisAngle(AXIS, tossTurn(t));
        props.flask.prop.place(_pos, _quat, 1);
      }
    }
    if (t >= 1) this.duration = 0;
  }

  private drawSparks(dt: number): void {
    this.sparkAge += dt;
    const k = this.sparkAge / SPARK_TIME;
    this.sparks.visible = k < 1;
    if (k >= 1) return;
    for (let i = 0; i < SPARKS; i++) {
      const a = i * 2.4;
      const out = 0.5 * k * (0.6 + 0.4 * ((i * 0.37) % 1));
      _pos.set(this.clapAt.x + Math.cos(a) * out, this.clapAt.y + Math.sin(a * 1.3) * out * 0.8 + 0.1 * k, this.clapAt.z + Math.sin(a) * out);
      this.sparks.setMatrixAt(i, _matrix.compose(_pos, IDENTITY, _scale.setScalar(1 - k)));
    }
    this.sparks.count = SPARKS;
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.sparks.dispose();
  }
}
