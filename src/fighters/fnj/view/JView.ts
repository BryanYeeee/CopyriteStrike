import { MathUtils, Vector3 } from 'three';
import { setJoint } from '../../../presentation/pose';
import { Actor, type Stroke } from './Actor';
import { GOLD_ARM, makeJ } from './look';

const _shoulder = new Vector3();
const _dir = new Vector3();
const RIGHT = { upper: 'upperArmR', fore: 'foreArmR', hand: 'handR' } as const;
const LEFT = { upper: 'upperArmL', fore: 'foreArmL', hand: 'handL' } as const;

export class JView extends Actor {
  /** The ball his arm is holding on to, if it is out. */
  ball: Readonly<Vector3> | null = null;

  constructor() {
    super(makeJ(), 0.05, 0xffcb39);
    this.rig.root.name = 'J';
  }

  protected shape({ load, weight }: Readonly<Stroke>, attacking: boolean): void {
    if (!attacking && !load) return;
    const { pose } = this;
    const s = this.mirrored ? -1 : 1;
    const [arm, other] = this.mirrored ? [LEFT, RIGHT] : [RIGHT, LEFT];
    setJoint(pose, 'spine', -0.34 * weight + 0.53 * load, s * (-0.36 * weight - 0.22 * load));
    setJoint(pose, arm.upper, -0.9 * weight - 1.1 * load, 0, s * 0.68 * weight);
    setJoint(pose, arm.fore, 0.32 * load);
    setJoint(pose, other.upper, -0.6 * weight + 1.85 * load, 0, s * -0.8 * weight);
  }

  /** Stretch the forearm to the target, and swell the fist on its own so a point-blank hit reads too. */
  protected override finish({ up, down, load, weight }: Readonly<Stroke>): void {
    const { rig } = this;
    const [arm, other] = this.mirrored ? [LEFT, RIGHT] : [RIGHT, LEFT];
    const reach = MathUtils.smoothstep(up, 0.28, 1) * (1 - MathUtils.smoothstep(down, 0.15, 0.94));
    const { upper, fore, fist: resting, punch } = GOLD_ARM;
    const size = MathUtils.lerp(resting, punch * this.heft, weight - load * 0.25);
    const fist = size / resting;
    let stretch = 1;
    if (reach > 0) {
      rig.jointPosition(arm.upper, _shoulder);
      _dir.subVectors(this.aim, _shoulder);
      const length = _dir.length() / rig.root.scale.x;
      rig.aim(arm.upper, _dir, reach);
      rig.aim(arm.fore, _dir, reach);
      rig.straighten(arm.hand, reach);
      stretch += reach * MathUtils.clamp((length - upper - 0.12 * size) / fore - 1, 0, 25);
    }
    const width = 1 + 1.65 * reach;
    rig.swell(arm.fore, width, stretch);
    rig.swell(arm.hand, fist / width, fist / stretch);
    rig.swell(other.fore, 1, 1);
    rig.swell(other.hand, 1, 1);
    if (!this.ball || weight > 0) return;
    rig.jointPosition(RIGHT.upper, _shoulder);
    _dir.subVectors(this.ball, _shoulder);
    rig.aim(RIGHT.upper, _dir, 1);
    rig.aim(RIGHT.fore, _dir, 1);
    rig.straighten(RIGHT.hand, 1);
  }

  dispose(): void { this.rig.dispose(); }
}
