// The double jump (§6.3): J's near hand swells up under F's feet, gives under his weight and heaves him
// off, then springs home. The sim lifts them both together; this is only how it looks. Render only.
import { MathUtils, Vector3 } from 'three';
import type { FView } from './FView';
import type { JView } from './JView';
import { bump } from './moves';

/** As `fnj.vault`'s defaults: F's weight lands on it, then up he goes; and the arm is back by the end (s). */
const LOAD = 0.09;
const HEAVE = 0.2;
const HOME = 0.44;
const HAND = 3.1;
/** How far under his feet it holds, gives, and is left behind (m). */
const UNDER = 0.3;
const GIVE = 0.16;
const BEHIND = 1.1;
const _at = new Vector3();
const _left = new Vector3();
const _right = new Vector3();

export class HandLift {
  private time = Infinity;

  constructor(private readonly f: FView, private readonly j: JView) {}

  start(): void { this.time = 0; }
  stop(): void { this.time = Infinity; }

  /** Before the bodies are posed: F squashes down onto it and shoots off it. */
  advance(dt: number): void {
    this.time += dt;
    const { time, f } = this;
    f.spring = time < HOME ? 0.2 * bump(time, LOAD, HEAVE, HOME) - 0.2 * bump(time, 0, LOAD, LOAD + 0.06) : 0;
  }

  /** Once they are. */
  update(): void {
    const { time, f, j } = this;
    if (time >= HOME || j.attacking) return;
    const reach = MathUtils.smoothstep(time, 0, 0.05) * (1 - MathUtils.smoothstep(time, HEAVE + 0.06, HOME));
    const left = MathUtils.smoothstep(time, HEAVE - 0.02, HOME);
    _at.lerpVectors(f.rig.jointPosition('footL', _left), f.rig.jointPosition('footR', _right), 0.5).y -= UNDER + GIVE * bump(time, 0, LOAD, HEAVE) + BEHIND * left;
    j.stretch(_at, reach, 1 + (HAND - 1) * reach);
  }
}
