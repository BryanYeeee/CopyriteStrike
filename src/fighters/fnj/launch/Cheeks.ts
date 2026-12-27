// J's rear when he launches F: two long, round, golden lobes that rise out of his back and close
// over F's legs (the user's reference). Render only.
import { Group, MathUtils, Vector3 } from 'three';
import { SIZE } from '../duo/formation';
import { Tendril } from '../view/Tendril';

const GOLD = 0xffb514;
/** Where they start and at their fattest (m). */
const ROOT = 0.4 * SIZE;
const FAT = 0.56 * SIZE;
/** Either side of F's legs, and past the middle of the grip (m). */
const APART = 0.45 * SIZE;
const PAST = 0.5 * SIZE;
const _side = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Slim at the root, swelling to a round end. */
const plump = (t: number): number => {
  const body = MathUtils.lerp(ROOT / FAT, 1, MathUtils.smoothstep(t, 0, 0.72));
  const end = Math.max(0, (t - 0.72) / 0.28);
  return body * Math.sqrt(Math.max(0, 1 - end * end));
};

export class Cheeks {
  readonly root = new Group();
  private readonly lobes = [new Tendril(GOLD, 18), new Tendril(GOLD, 18)] as const;

  constructor() { for (const { mesh } of this.lobes) this.root.add(mesh); }

  /**
   * From J's hips to the grip, along `dir`. `size` 0 hides them; `squash` 1 is wound right down;
   * below 0 they stretch out after F.
   */
  update(hips: Readonly<Vector3>, grip: Readonly<Vector3>, dir: Readonly<Vector3>, yaw: number, size: number, squash: number): void {
    _side.set(Math.cos(yaw), 0, -Math.sin(yaw));
    for (let i = 0; i < 2; i++) {
      const { curve, mesh } = this.lobes[i]!;
      mesh.visible = size > 0.02;
      if (!mesh.visible) continue;
      const s = i ? 1 : -1;
      const long = PAST * (1 - 1.3 * squash);
      curve.v3.copy(grip).addScaledVector(dir, long).addScaledVector(_side, s * APART * (1 + 0.25 * Math.max(0, squash)));
      curve.v0.copy(hips).addScaledVector(_side, s * 0.17 * SIZE);
      curve.v3.lerpVectors(curve.v0, curve.v3, size);
      curve.v1.copy(curve.v0).addScaledVector(UP, 0.85 * SIZE * size * (1 - 0.4 * Math.max(0, squash)));
      curve.v2.copy(curve.v3).addScaledVector(dir, -0.8 * SIZE * size * (1 - 0.75 * Math.max(0, squash)));
      this.lobes[i]!.fatten(FAT * size * (1 + 0.28 * Math.max(0, squash) + 0.12 * Math.min(0, squash)), plump);
    }
  }

  dispose(): void { for (const lobe of this.lobes) lobe.dispose(); }
}
