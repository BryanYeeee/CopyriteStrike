// M-Man's one-shot animations (docs/characters/m-man.md §7): the six punch strokes. On foot each
// takes the whole body; flying, only the trunk and arms, so he keeps the flying position.
import { MathUtils } from 'three';
import type { ActionDef } from '../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../presentation/pose';
import { extension, STROKES, type Stroke } from './punch/strokes';

const { lerp } = MathUtils;
/** Extra forward reach for the arms when the body leans level. */
const FLYING_REACH = 1.1;

function strokePose(out: Pose, stroke: Stroke, e: number, flying: boolean, index: number): void {
  const hand = stroke.hand;
  const other = hand === 'L' ? 'R' : 'L';
  /** +1 for the right hand: a positive chest yaw drives that shoulder forward. */
  const s = hand === 'R' ? 1 : -1;
  const big = index === 2;
  const reach = flying ? FLYING_REACH : 0;
  let x: number;
  let elbow: number;
  let wide = 0.1;
  let twist: number;
  let lean = 0;
  if (stroke.shape === 'straight') {
    x = lerp(0.35, 1.6, e) + reach;
    elbow = lerp(2.0, 0, e);
    twist = s * 0.7 * e;
    lean = -0.12 * e;
  } else if (stroke.shape === 'uppercut') {
    x = lerp(0.1, big ? 2.85 : 2.3, e) + reach * 0.6;
    elbow = lerp(1.5, big ? 0.5 : 1.3, e);
    twist = s * (big ? 0.65 : 0.5) * e;
    lean = (big ? 0.28 : 0.16) * e;
  } else {
    x = lerp(0.6, 1.45, e) + reach;
    elbow = lerp(1.7, 0.85, e);
    wide = lerp(1.5, -0.35, e);
    twist = s * 0.7 * lerp(-0.2, 1, e);
  }
  setJoint(out, `upperArm${hand}`, x, 0, s * wide);
  // A hook's elbow bends across, in the flat; the others bend upward.
  if (stroke.shape === 'hook') setJoint(out, `foreArm${hand}`, 0, 0, -s * elbow * 1.4);
  else setJoint(out, `foreArm${hand}`, elbow);
  // The other fist guards the chin.
  setJoint(out, `upperArm${other}`, 0.65 + reach * 0.4, 0, s * 0.12);
  setJoint(out, `foreArm${other}`, 2.15);
  setJoint(out, 'spine', lean, twist * 0.35);
  setJoint(out, 'chest', lean * 0.6, twist * 0.65);
  setJoint(out, 'head', flying ? 0.5 : -lean, -twist * 0.9);
  if (flying) return;

  const hit = Math.max(0, e);
  const load = Math.max(0, -e) / 0.3;
  if (stroke.shape === 'straight') {
    // The rear foot kicks back and the front knee comes up.
    setJoint(out, `thigh${hand}`, -0.75 * hit, 0, s * 0.08);
    setJoint(out, `shin${hand}`, -0.25 - 0.5 * load);
    setJoint(out, `foot${hand}`, -0.8);
    setJoint(out, `thigh${other}`, 0.55 * hit + 0.2);
    setJoint(out, `shin${other}`, -0.9 * hit - 0.3);
    setJoint(out, `foot${other}`, -0.3);
  } else if (stroke.shape === 'uppercut') {
    // Knees dip, then the whole body unfolds upward.
    const dip = load * (big ? 1 : 0.7);
    setJoint(out, `thigh${hand}`, 1.0 * dip - 0.2 * hit);
    setJoint(out, `shin${hand}`, -1.7 * dip - 0.1);
    setJoint(out, `foot${hand}`, -0.9 * hit);
    setJoint(out, `thigh${other}`, 0.7 * dip + (big ? 1.25 : 0.8) * hit);
    setJoint(out, `shin${other}`, -1.2 * dip - 1.7 * hit);
    setJoint(out, `foot${other}`, -0.6);
    out.drop = 0.22 * dip - 0.08 * hit;
    out.pitch = 0.14 * hit;
  } else {
    // Hips whip round with the trailing leg.
    setJoint(out, 'hips', 0, twist * 0.5);
    setJoint(out, `thigh${hand}`, -0.3 * hit, twist * 0.5, s * 0.75 * hit);
    setJoint(out, `shin${hand}`, -0.9 * hit - 0.2);
    setJoint(out, `foot${hand}`, -0.7);
    setJoint(out, `thigh${other}`, 0.6 * hit + 0.1);
    setJoint(out, `shin${other}`, -1.3 * hit - 0.2);
    setJoint(out, `foot${other}`, -0.4);
  }
}

function strokeAction(index: number, flying: boolean): ActionDef {
  const stroke = STROKES[index]!;
  const total = stroke.windup + stroke.strike + stroke.recovery;
  return {
    mask: flying ? 'upper' : 'full',
    blendIn: 0.04,
    blendOut: 0.08,
    pose: (out, t) => strokePose(
      out, stroke, extension(t * total, stroke.windup, stroke.strike, stroke.recovery), flying, index,
    ),
  };
}

export const PUNCH_ACTIONS = STROKES.map((_, i) => strokeAction(i, false));
export const FLYING_PUNCH_ACTIONS = STROKES.map((_, i) => strokeAction(i, true));
