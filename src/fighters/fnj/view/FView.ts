import { addJoint, setJoint } from '../../../presentation/pose';
import { PAIRS } from '../arsenal/pairs';
import { Actor, type Stroke } from './Actor';
import { makeF } from './look';
import { swordArm } from './poses';
import { SwordView } from './SwordView';

export class FView extends Actor {
  readonly blade = new SwordView();

  constructor() {
    super(makeF(), 0.085, 0x49dbff);
    this.rig.root.name = 'F';
    this.blade.equip(PAIRS[0].model);
    this.rig.mount('handR', this.blade);
    this.rig.mount('foreArmR', this.blade.bracelet);
  }

  protected shape({ load, swing, weight }: Readonly<Stroke>, _attacking: boolean, rolling: boolean): void {
    if (!rolling) swordArm(this.pose, this.mirrored ? 1 - swing : swing, weight);
    if (!load) return;
    // Draw the blade up over the right shoulder before cutting across.
    addJoint(this.pose, 'handR', 1.38 * load);
    setJoint(this.pose, 'spine', 0.14 * load, -0.36 * load);
  }

  dispose(): void {
    this.blade.dispose();
    this.rig.dispose();
  }
}
