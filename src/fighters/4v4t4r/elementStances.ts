// How each element stands and runs, and the blend between them on a switch. Presentation only.
import { blendPose, createPose, type Pose } from '../../presentation/pose';
import type { PoseInput } from '../../presentation/poses';
import { airIdle, airRun } from './air/poses';
import { earthIdle, earthRun } from './earth/poses';
import { fireIdle, fireRun } from './fire/poses';
import type { Element } from './movementProfiles';
import { waterIdle, waterRun } from './water/poses';

type StancePose = (pose: Pose, input: PoseInput, bank?: number) => void;

export const STANCE_POSES: Record<Element, { idle: StancePose; run: StancePose }> = {
  air: { idle: airIdle, run: airRun },
  water: { idle: waterIdle, run: waterRun },
  earth: { idle: earthIdle, run: earthRun },
  fire: { idle: fireIdle, run: fireRun },
};

/** Seconds a switch takes to change her stance. */
const BLEND = 0.25;

export class ElementStance {
  private from: Element = 'air';
  private to: Element = 'air';
  private left = 0;
  private readonly old = createPose();

  /** Writes the idle or run of `element` into `pose`, easing out of the last one. */
  apply(
    pose: Pose, element: Element, gait: 'idle' | 'run', input: PoseInput, bank: number, dt: number,
  ): void {
    if (element !== this.to) {
      this.from = this.to;
      this.to = element;
      this.left = BLEND;
    }
    this.left = Math.max(0, this.left - dt);
    STANCE_POSES[element][gait](pose, input, bank);
    if (this.left <= 0) return;
    STANCE_POSES[this.from][gait](this.old, input, bank);
    blendPose(pose, this.old, this.left / BLEND);
  }
}
