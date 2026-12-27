import { MathUtils, Matrix4, Vector3 } from 'three';
import type { Mannequin } from './Mannequin';

export const CROUCH = 0.7;
export const SWING = 0.55;
export const RECOVER = 0.65;
export const SWEEP = CROUCH + SWING + RECOVER;

export function crouchAmount(time: number): number {
  return MathUtils.smoothstep(time, 0, CROUCH) - MathUtils.smoothstep(time, CROUCH + SWING, SWEEP);
}

function limb() {
  return { thigh: new Matrix4(), shin: new Matrix4(), foot: new Matrix4(),
    upper: new Matrix4(), forearm: new Matrix4() };
}

/** The renderer and combat sample the same pose. Local +Z points forward. */
export class GiantRig {
  readonly pelvis = new Matrix4();
  readonly chest = new Matrix4();
  readonly head = new Matrix4();
  readonly left = limb();
  readonly right = limb();
  private readonly root = new Matrix4();
  private readonly temp = new Matrix4();
  private readonly scale = new Vector3();

  pose(m: Mannequin, feet: Vector3, time: number): void {
    const { temp, root } = this;
    root.makeRotationY(m.facingYaw + Math.PI).scale(this.scale.setScalar(m.scale)).setPosition(feet);
    const across = MathUtils.smoothstep(time, CROUCH, CROUCH + SWING);
    const up = MathUtils.smoothstep(time, CROUCH + SWING, SWEEP);
    const crouch = crouchAmount(time);
    const twist = 0.81 * MathUtils.smoothstep(time, 0, CROUCH * 0.85) - 2.25 * across + 1.44 * up;
    const gait = m.phase === 'sweep' ? 0 : Math.sin(m.stride) * Math.min(1, Math.hypot(m.velocity.x, m.velocity.z) * 0.29);
    // Fold the two leg segments above planted ankles. The resulting hip carries the torso.
    const shin = 1.22 * crouch, thigh = -1.2 * crouch;
    const y = 0.13 + 0.396 * Math.cos(shin) + 0.424 * Math.cos(thigh);
    const z = 0.396 * Math.sin(shin) + 0.424 * Math.sin(thigh);
    this.pelvis.copy(root).multiply(temp.makeTranslation(0, y, z));
    const lean = 0.08 + 1.2 * crouch;
    this.chest.copy(this.pelvis).multiply(temp.makeRotationY(twist)).multiply(temp.makeRotationX(lean));
    this.head.copy(this.chest).multiply(temp.makeTranslation(0, 0.65, 0))
      .multiply(temp.makeRotationX(-0.93 * crouch)).multiply(temp.makeRotationY(-twist * 0.65));
    for (let side = -1; side <= 1; side += 2) {
      const limb = side > 0 ? this.right : this.left;
      const step = side * gait;
      const bend = Math.max(0, -step) * 0.72;
      limb.thigh.copy(this.pelvis).multiply(temp.makeTranslation(0.137 * side, 0, 0))
        .multiply(temp.makeRotationX(thigh - step * 0.48 - bend * 0.5));
      limb.shin.copy(limb.thigh).multiply(temp.makeTranslation(0, -0.424, 0))
        .multiply(temp.makeRotationX(shin - thigh + bend));
      limb.foot.copy(limb.shin).multiply(temp.makeTranslation(0, -0.396, 0))
        .multiply(temp.makeRotationX(-shin + step * 0.48 - bend * 0.5));
      const shoulder = side > 0 ? -0.22 : 1.42;
      limb.upper.copy(this.chest).multiply(temp.makeTranslation(0.305 * side, 0.5, 0))
        .multiply(temp.makeRotationX(-lean + shoulder * crouch + step * 0.39));
      if (side < 0) limb.upper.multiply(temp.makeRotationZ(-0.63 * crouch));
      limb.forearm.copy(limb.upper).multiply(temp.makeTranslation(0, -0.31, 0))
        .multiply(temp.makeRotationX(-0.34 - 0.2 * step - (side > 0 ? 0.54 : 0.62) * crouch));
    }
  }
}
