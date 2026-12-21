// M-Man's one-shot animations (docs/characters/m-man.md §7): the six punch strokes. On foot each
// takes the whole body; flying, only the trunk and arms, so he keeps the flying position.
import { MathUtils } from 'three';
import type { ActionDef } from '../../presentation/ActionLayer';
import { setJoint, type Pose } from '../../presentation/pose';
import { extension, PULL, STROKES, type Stroke } from './punch/strokes';

const { lerp } = MathUtils;
/** Extra forward reach for the arms when the body leans level. */
const FLYING_REACH = 1.1;

/** The punching side at one key of a stroke. `twist` is positive toward the punching shoulder. */
interface Key {
  x: number; wide: number; elbow: number; twist: number; lean: number;
  /** The other arm. */
  offX: number; offElbow: number;
}
const key = (
  x: number, wide: number, elbow: number, twist: number, lean: number, offX = 0.65, offElbow = 2.15,
): Key => ({ x, wide, elbow, twist, lean, offX, offElbow });

const GUARD = key(0.45, 0.15, 2.0, 0, 0);
/** Wound right back, then thrown with everything, the other arm whipping back to balance. */
const KEYS: Record<Stroke['shape'], { wound: Key; hit: Key }> = {
  straight: { wound: key(-0.9, 0.4, 2.0, -0.95, 0.2, 1.3, 0.9), hit: key(1.65, -0.08, 0, 1.3, -0.4, -0.7, 1.7) },
  uppercut: { wound: key(-0.9, 0.25, 1.3, -0.9, -0.45), hit: key(2.9, 0.1, 0.35, 1.0, 0.4, -0.8, 1.5) },
  hook: { wound: key(0.9, 1.85, 0.9, -1.25, 0.05, 1.2, 1.2), hit: key(1.55, -0.6, 1.0, 1.35, -0.22, -0.5, 1.9) },
};

function strokePose(out: Pose, stroke: Stroke, e: number, flying: boolean, index: number): void {
  const hand = stroke.hand;
  const other = hand === 'L' ? 'R' : 'L';
  /** +1 for the right hand: a positive chest yaw drives that shoulder forward. */
  const s = hand === 'R' ? 1 : -1;
  const big = index === 2;
  const reach = flying ? FLYING_REACH : 0;
  const to = e < 0 ? KEYS[stroke.shape].wound : KEYS[stroke.shape].hit;
  const w = e < 0 ? -e / PULL : e;
  const at = (field: keyof Key) => lerp(GUARD[field], to[field], w);
  const scale = big ? 1.15 : 1;
  const x = at('x') * (stroke.shape === 'uppercut' ? scale : 1) + reach * (stroke.shape === 'uppercut' ? 0.6 : 1);
  const elbow = Math.max(0, at('elbow'));
  const twist = s * at('twist') * scale;
  const lean = at('lean') * scale;
  setJoint(out, `upperArm${hand}`, x, 0, s * at('wide'));
  // A hook's elbow bends across, in the flat; the others bend upward.
  if (stroke.shape === 'hook') setJoint(out, `foreArm${hand}`, 0, 0, -s * elbow * 1.4);
  else setJoint(out, `foreArm${hand}`, elbow);
  setJoint(out, `upperArm${other}`, at('offX') + reach * 0.4, 0, -s * 0.2);
  setJoint(out, `foreArm${other}`, at('offElbow'));
  setJoint(out, 'spine', lean, twist * 0.45);
  setJoint(out, 'chest', lean * 0.7, twist * 0.75);
  setJoint(out, 'head', flying ? 0.5 : -lean, -twist);
  if (flying) return;

  const hit = Math.max(0, e);
  const load = Math.max(0, -e) / PULL;
  if (stroke.shape === 'straight') {
    // Sits back onto the rear leg, then lunges off it.
    setJoint(out, `thigh${hand}`, 0.5 * load - 1.0 * hit, 0, s * 0.12);
    setJoint(out, `shin${hand}`, -0.9 * load - 0.3);
    setJoint(out, `foot${hand}`, -0.9);
    setJoint(out, `thigh${other}`, 1.15 * hit + 0.2);
    setJoint(out, `shin${other}`, -1.5 * hit - 0.3);
    setJoint(out, `foot${other}`, -0.3);
    out.drop = 0.12 * load + 0.08 * hit;
    out.pitch = 0.12 * load - 0.25 * hit;
  } else if (stroke.shape === 'uppercut') {
    // Crouches deep, then the whole body unfolds upward.
    const dip = load * (big ? 1 : 0.75);
    setJoint(out, `thigh${hand}`, 1.35 * dip - 0.35 * hit);
    setJoint(out, `shin${hand}`, -2.1 * dip - 0.1);
    setJoint(out, `foot${hand}`, -0.9 * hit);
    setJoint(out, `thigh${other}`, 0.9 * dip + (big ? 1.6 : 1.1) * hit);
    setJoint(out, `shin${other}`, -1.5 * dip - 2.0 * hit);
    setJoint(out, `foot${other}`, -0.6);
    out.drop = 0.38 * dip - 0.14 * hit;
    out.pitch = -0.25 * dip + (big ? 0.35 : 0.22) * hit;
  } else {
    // Hips whip round with the trailing leg flung out.
    setJoint(out, 'hips', 0, twist * 0.7);
    setJoint(out, `thigh${hand}`, -0.5 * hit, twist * 0.6, s * 1.1 * hit);
    setJoint(out, `shin${hand}`, -1.0 * hit - 0.2);
    setJoint(out, `foot${hand}`, -0.7);
    setJoint(out, `thigh${other}`, 0.9 * hit + 0.1);
    setJoint(out, `shin${other}`, -1.7 * hit - 0.2);
    setJoint(out, `foot${other}`, -0.4);
    out.drop = 0.14 * load;
  }
}

function strokeAction(index: number, flying: boolean): ActionDef {
  const stroke = STROKES[index]!;
  const total = stroke.windup + stroke.strike + stroke.recovery;
  return {
    mask: flying ? 'upper' : 'full',
    // The presenter's joint easing carries one stroke into the next.
    blendIn: 0,
    blendOut: 0.12,
    pose: (out, t) => strokePose(
      out, stroke, extension(t * total, stroke.windup, stroke.strike, stroke.recovery), flying, index,
    ),
  };
}

/** Both arms from his chest up over his head: the throw. */
export const THROW_ACTION: ActionDef = {
  mask: 'upper',
  blendIn: 0,
  blendOut: 0.15,
  pose: (out, t) => {
    const heave = MathUtils.smoothstep(t, 0, 0.35);
    for (const side of ['L', 'R'] as const) {
      setJoint(out, `upperArm${side}`, lerp(1.3, 3.0, heave), 0, side === 'L' ? -0.2 : 0.2);
      setJoint(out, `foreArm${side}`, lerp(1.4, 0.1, heave));
    }
    setJoint(out, 'spine', lerp(-0.3, 0.3, heave));
    setJoint(out, 'chest', lerp(-0.2, 0.3, heave));
    setJoint(out, 'head', 0.3 * heave);
  },
};

export const PUNCH_ACTIONS = STROKES.map((_, i) => strokeAction(i, false));
export const FLYING_PUNCH_ACTIONS = STROKES.map((_, i) => strokeAction(i, true));
