// Bends the front of Rattlesnake Jake's body to meet the back of his skull however he holds his head, so
// the two never come apart. It only changes what is drawn. Render only.
import { MathUtils, type Quaternion, Vector3 } from 'three';
import { LONG } from './faceShape';
import type { Pose, Spine } from './Spine';

const { smoothstep } = MathUtils;
/** Where his skull ends, in head units behind its middle; and where the neck is its own again (m). */
const NAPE = 1.72 * LONG, FREE = 54;
/** His neck joins low on the skull (head units), under the hat and up against the jaw, and a little thinner. */
const DROP = 0.2, THIN = 0.86;
/** It holds the line of the skull this far past it (in chords), and the line of the body as far. */
const EASE = 0.9;
const _nape = new Vector3(), _from = new Vector3(), _far = new Vector3(), _to = new Vector3(), _b = new Vector3();

export class NeckBend {
  private spine!: Spine;
  private start = 0;
  private chord = 0;
  private readonly middle = new Vector3();
  private readonly way = new Vector3();

  /** Call once a frame: the middle of the head, how it is turned, and how big a head unit is (m). */
  aim(spine: Spine, middle: Readonly<Vector3>, turn: Readonly<Quaternion>, size: number, pose: Pose): void {
    this.spine = spine;
    const way = this.way.set(0, 0, 1).applyQuaternion(turn);
    this.middle.set(0, -DROP * size, 0).applyQuaternion(turn).add(middle);
    this.start = NAPE * size;
    _nape.copy(this.middle).addScaledVector(way, -this.start);
    spine.at(FREE, _far, pose);
    this.chord = _far.distanceTo(_nape);
    spine.at(FREE + 2, _to, pose);
    spine.at(FREE - 2, _b, pose);
    _to.sub(_b).normalize().multiplyScalar(this.chord * EASE);
    _from.copy(way).multiplyScalar(-this.chord * EASE);
  }

  /** Moves the point `back` metres behind the head into place. */
  place(back: number, out: Vector3): void {
    if (back >= FREE) return;
    if (back <= this.start) {
      // Straight through the skull.
      out.copy(this.middle).addScaledVector(this.way, -back);
      return;
    }
    const t = (back - this.start) / (FREE - this.start), u = t * t, v = u * t;
    out.copy(_nape).multiplyScalar(2 * v - 3 * u + 1)
      .addScaledVector(_from, v - 2 * u + t).addScaledVector(_far, 3 * u - 2 * v).addScaledVector(_to, v - u);
    // His throat may rest on the sand, but not sink into it.
    const least = this.spine.radius(back) * 0.9;
    if (_far.y > 0 && out.y < least) out.y = least;
  }

  /** How thick it is, as a share of its own thickness: nothing where it would show in his open mouth. */
  thickness(back: number): number {
    const neck = THIN + (1 - THIN) * smoothstep(back, this.start, FREE);
    return neck * smoothstep(back, this.start * 0.42, this.start * 0.72);
  }
}
