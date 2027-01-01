// Bends the front of Rattlesnake Jake's body to meet the back of his skull however he holds his head, so
// the two never come apart. It only changes what is drawn. Render only.
import { MathUtils, Vector3 } from 'three';
import { LONG } from './faceShape';
import type { Pose, Spine } from './Spine';

const { smoothstep } = MathUtils;
/** Where his skull ends, in head units behind its middle; and where the neck is its own again (m). */
const NAPE = 1.72 * LONG, FREE = 54;
/** It holds the line of the skull this far past it (in chords), and the line of the body as far. */
const EASE = 0.9;
const _nape = new Vector3(), _from = new Vector3(), _far = new Vector3(), _to = new Vector3(), _b = new Vector3();

export class NeckBend {
  private spine!: Spine;
  private start = 0;
  private chord = 0;
  private readonly middle = new Vector3();
  private readonly way = new Vector3();

  /** Call once a frame: the middle of the head, the way it faces, and how big a head unit is (m). */
  aim(spine: Spine, middle: Readonly<Vector3>, way: Readonly<Vector3>, size: number, pose: Pose): void {
    this.spine = spine;
    this.middle.copy(middle);
    this.way.copy(way);
    this.start = NAPE * size;
    _nape.copy(middle).addScaledVector(way, -this.start);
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

  /** What is inside his skull is thin enough not to show in his open mouth, as a share of its thickness. */
  thickness(back: number): number {
    return 0.2 + 0.8 * smoothstep(back, this.start * 0.5, this.start * 0.86);
  }
}
