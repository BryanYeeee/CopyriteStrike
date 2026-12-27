import { MathUtils, Vector3 } from 'three';
import { setJoint } from '../../../presentation/pose';
import { Actor, type Stroke } from './Actor';
import { GOLD_ARM, makeJ } from './look';

const _shoulder = new Vector3();
const _dir = new Vector3();

export class JView extends Actor {
  constructor() {
    super(makeJ(), 0.05, 0xffcb39);
    this.rig.root.name = 'J';
  }

  protected shape({ load, weight }: Readonly<Stroke>, attacking: boolean): void {
    if (!attacking && !load) return;
    const { pose } = this;
    setJoint(pose, 'spine', -0.34 * weight + 0.53 * load, -0.36 * weight - 0.22 * load);
    setJoint(pose, 'upperArmR', -0.9 * weight - 1.1 * load, 0, 0.68 * weight);
    setJoint(pose, 'foreArmR', 0.32 * load);
    setJoint(pose, 'upperArmL', -0.6 * weight + 1.85 * load, 0, -0.8 * weight);
  }

  /** Stretch the forearm to the target, and swell the fist on its own so a point-blank hit reads too. */
  protected override finish({ up, down, load, weight }: Readonly<Stroke>): void {
    const { rig } = this;
    const reach = MathUtils.smoothstep(up, 0.28, 1) * (1 - MathUtils.smoothstep(down, 0.15, 0.94));
    const { upper, fore, fist: resting, punch } = GOLD_ARM;
    const size = MathUtils.lerp(resting, punch, weight - load * 0.25);
    const fist = size / resting;
    let stretch = 1;
    if (reach > 0) {
      rig.jointPosition('upperArmR', _shoulder);
      _dir.subVectors(this.aim, _shoulder);
      const length = _dir.length() / rig.root.scale.x;
      rig.aim('upperArmR', _dir, reach);
      rig.aim('foreArmR', _dir, reach);
      rig.straighten('handR', reach);
      stretch += reach * MathUtils.clamp((length - upper - 0.12 * size) / fore - 1, 0, 25);
    }
    const width = 1 + 1.65 * reach;
    rig.swell('foreArmR', width, stretch);
    rig.swell('handR', fist / width, fist / stretch);
  }

  dispose(): void { this.rig.dispose(); }
}
