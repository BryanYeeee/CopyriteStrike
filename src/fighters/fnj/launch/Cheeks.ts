// J's rear when he launches F: two long lobes that he uses like a pair of hands. They reach out of
// his backside, swell to round ends, and grip F between them (the user's reference). Render only.
import { Group, MathUtils, Vector3 } from 'three';
import { SIZE } from '../duo/formation';
import { Tendril } from '../view/Tendril';

const GOLD = 0xffb514;
/** As shares of how big he is. */
const FAT = 0.235 * SIZE;
const APART = 0.175 * SIZE;
const PAST = 0.1 * SIZE;
const _side = new Vector3();
const _out = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Broad where it leaves him, and fuller still at the round end. */
const plump = (t: number): number => {
  const body = MathUtils.lerp(0.8, 1, MathUtils.smoothstep(t, 0.1, 0.68));
  const end = Math.max(0, (t - 0.68) / 0.32);
  return body * Math.sqrt(Math.max(0, 1 - end * end));
};

export class Cheeks {
  readonly root = new Group();
  private readonly lobes = [new Tendril(GOLD, 18), new Tendril(GOLD, 18)] as const;

  constructor() { for (const { mesh } of this.lobes) this.root.add(mesh); }

  /** From J's `hips` to the `grip`, where they point along `way`. `big`: his size; `out` 0 hides them. */
  update(hips: Readonly<Vector3>, grip: Readonly<Vector3>, way: Readonly<Vector3>, big: number, out: number): void {
    _out.subVectors(grip, hips).setY(0);
    if (_out.lengthSq() < 1e-6) _out.set(0, 0, -1);
    _out.normalize();
    _side.crossVectors(_out, UP);
    const long = grip.distanceTo(hips);
    for (let i = 0; i < 2; i++) {
      const lobe = this.lobes[i]!, { curve, mesh } = lobe;
      mesh.visible = out > 0.02;
      if (!mesh.visible) continue;
      const s = i ? 1 : -1;
      curve.v0.copy(hips).addScaledVector(_side, s * APART * big);
      curve.v3.copy(grip).addScaledVector(way, PAST * big).addScaledVector(_side, s * APART * big);
      curve.v3.lerpVectors(curve.v0, curve.v3, out);
      // Straight out of his back, then along F.
      curve.v1.copy(curve.v0).addScaledVector(_out, 0.45 * long * out).addScaledVector(_side, s * 0.05 * big);
      curve.v2.copy(curve.v3).addScaledVector(way, -0.35 * long * out).addScaledVector(_side, s * 0.05 * big);
      lobe.fatten(FAT * big * out, plump);
    }
  }

  dispose(): void { for (const lobe of this.lobes) lobe.dispose(); }
}
