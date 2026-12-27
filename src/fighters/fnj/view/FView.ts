import { addJoint, setJoint } from '../../../presentation/pose';
import { Actor, type Stroke } from './Actor';
import { makeF } from './figures';
import { swordArm } from './poses';
import { SwordView } from './SwordView';

export class FView extends Actor {
  readonly blade = new SwordView();

  constructor() {
    super(makeF(), 0.085);
    this.rig.root.name = 'F';
    this.rig.mount('handR', this.blade);
    this.rig.mount('foreArmR', this.blade.coil);
  }

  protected shape({ load, swing, weight }: Readonly<Stroke>, _attacking: boolean, rolling: boolean): void {
    if (!rolling) swordArm(this.pose, swing, weight);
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
