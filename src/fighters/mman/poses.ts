// M-Man's movement poses (docs/characters/m-man.md §6). He never walks: every one of them
// floats. Joint angles are art, not tuning. +x swings a hanging limb forward; a positive foot
// raises the toes.
import { MathUtils } from 'three';
import type { MotorSnapshot } from '../../movement/types';
import { blendPose, clearPose, createPose, setJoint, type Pose } from '../../presentation/pose';

/** Seconds between idle fidgets, and how long one lasts. */
const FIDGET_EVERY = 6;
const FIDGET_TIME = 1.2;
/** A negative spread brings the legs in under him. */
const CLOSE = -0.045;

function leg(
  pose: Pose, side: 'L' | 'R', thigh: number, shin: number, foot: number, spread = 0,
): void {
  const out = side === 'L' ? -1 : 1;
  setJoint(pose, `thigh${side}`, thigh, 0, out * spread);
  setJoint(pose, `shin${side}`, shin);
  setJoint(pose, `foot${side}`, foot);
}

function arm(pose: Pose, side: 'L' | 'R', x: number, out: number, elbow: number, inward = 0): void {
  const s = side === 'L' ? -1 : 1;
  setJoint(pose, `upperArm${side}`, x, 0, s * out);
  setJoint(pose, `foreArm${side}`, elbow, 0, -s * inward);
}

/** Elbows out, knuckles on the belt, leaving the emblem clear. */
function handOnHip(pose: Pose, side: 'L' | 'R', breath = 0): void {
  const s = side === 'L' ? -1 : 1;
  setJoint(pose, `upperArm${side}`, 0.04, 0, s * (0.67 + breath));
  setJoint(pose, `foreArm${side}`, 0.08, -s * 0.36, -s * 1.57);
}

/** Proud: fists on hips, chin up, one knee bent and the other leg straight to a pointed toe. */
export function heroPose(pose: Pose, time: number): void {
  const breath = 0.02 * Math.sin(time * 2);
  setJoint(pose, 'spine', 0.05 + breath);
  setJoint(pose, 'chest', 0.05);
  setJoint(pose, 'head', 0.09 - breath);
  handOnHip(pose, 'L', breath);
  handOnHip(pose, 'R', breath);
  leg(pose, 'L', 0.34, -0.72, -0.45, CLOSE);
  leg(pose, 'R', 0.0, -0.04, -0.75, CLOSE);
  fidget(pose, time);
}

/** A confident glance aside, or a single heel click, turn about. */
function fidget(pose: Pose, time: number): void {
  const into = (time % FIDGET_EVERY) - (FIDGET_EVERY - FIDGET_TIME);
  if (into <= 0) return;
  const t = into / FIDGET_TIME;
  const w = Math.sin(Math.PI * t);
  if (Math.floor(time / FIDGET_EVERY) % 2 === 0) {
    setJoint(pose, 'head', 0.12, 0.7 * Math.min(1, 1.8 * w), -0.08 * w);
  } else {
    const click = Math.sin(3 * Math.PI * t) * w;
    leg(pose, 'L', 0.34 * (1 - w), -0.72 * (1 - w), -0.6, CLOSE + 0.22 * click);
    leg(pose, 'R', 0.0, -0.04, -0.75, CLOSE + 0.22 * click);
  }
}

/** Gliding: leaning into the motion, the pointed leg trailing, arms loose. */
function glidePose(pose: Pose, time: number, ahead: number, sprint: boolean): void {
  const swing = 0.12 * Math.sin(time * 3.2);
  const back = Math.max(0, -ahead);
  const lean = MathUtils.degToRad(sprint ? 25 : 13);
  pose.pitch = -ahead * lean;
  setJoint(pose, 'chest', 0.06);
  setJoint(pose, 'head', 0.08 + ahead * lean * 0.8);
  if (sprint) {
    arm(pose, 'L', 1.05, 0.12, 0.9);
    arm(pose, 'R', -0.55 + swing * 0.5, 0.22, 0.2);
    leg(pose, 'L', -0.12, -0.3, -0.85, 0.03);
    leg(pose, 'R', -0.38, -0.12, -0.9, 0.03);
    return;
  }
  arm(pose, 'L', 0.12 + swing - 0.35 * ahead, 0.3 + 0.55 * back, 0.3);
  arm(pose, 'R', 0.12 - swing - 0.35 * ahead, 0.3 + 0.55 * back, 0.3);
  leg(pose, 'L', 0.3 + 0.25 * back, -0.7, -0.5, 0.06);
  leg(pose, 'R', -0.34 * ahead + swing * 0.3, -0.12, -0.8, 0.04);
}

/** On his side, propping his head, the other fist on his hip, kicking lazily. `side`: ±1. */
function lyingPose(pose: Pose, time: number, side: number): void {
  const low = side >= 0 ? 'R' : 'L';
  const high = side >= 0 ? 'L' : 'R';
  const s = low === 'L' ? -1 : 1;
  setJoint(pose, `upperArm${low}`, 0.25, 0, s * 2.25);
  setJoint(pose, `foreArm${low}`, 0.35, 0, s * 2.2);
  handOnHip(pose, high);
  const kick = Math.sin(time * 7);
  leg(pose, low, 0.3 + 0.28 * kick, -0.85 - 0.3 * kick, -0.7, 0.02);
  leg(pose, high, 0.3 - 0.28 * kick, -0.85 + 0.3 * kick, -0.7, 0.02);
  setJoint(pose, 'spine', 0.04, 0, s * 0.08);
  // Head up off the pillow hand.
  setJoint(pose, 'head', 0.05, 0, s * 0.3);
}

/** A springy hop: knees tuck on the way up, then the legs snap together to pointed toes. */
function jumpPose(pose: Pose, rise: number): void {
  const tuck = MathUtils.clamp((rise - 5) / 5, 0, 1);
  arm(pose, 'L', 0.5, 0.55, 0.5);
  arm(pose, 'R', 0.5, 0.55, 0.5);
  leg(pose, 'L', 1.35 * tuck, -2.0 * tuck, -0.8, 0.02);
  leg(pose, 'R', 1.2 * tuck, -1.8 * tuck, -0.8, 0.02);
  setJoint(pose, 'chest', 0.08);
  setJoint(pose, 'head', 0.1);
}

/** A hero's descent: chest out, chin up, fists held low and wide, one knee drawn up. */
function fallPose(pose: Pose, time: number): void {
  const breath = Math.sin(time * 2.4) * 0.035;
  arm(pose, 'L', -0.22, 0.62 + breath, 0.42);
  arm(pose, 'R', -0.22, 0.62 + breath, 0.42);
  leg(pose, 'L', 0.95, -1.6 - breath, -0.75, -0.02);
  leg(pose, 'R', -0.06, -0.06, -0.95, -0.03);
  setJoint(pose, 'spine', 0.08);
  setJoint(pose, 'chest', 0.14);
  setJoint(pose, 'head', 0.05);
  pose.pitch = 0.06;
}

/** Knees up and arms folded, sat on nothing. */
function crouchPose(pose: Pose): void {
  setJoint(pose, 'upperArmL', 0.55, 0, -0.12);
  setJoint(pose, 'foreArmL', 0.45, 0, 1.6);
  setJoint(pose, 'upperArmR', 0.45, 0, 0.12);
  setJoint(pose, 'foreArmR', 0.55, 0, -1.6);
  leg(pose, 'L', 1.55, -1.9, -0.4, 0.1);
  leg(pose, 'R', 1.4, -1.75, -0.5, 0.1);
  setJoint(pose, 'spine', -0.1);
  setJoint(pose, 'head', 0.1);
}

/** Lounging on an invisible sofa: hands behind his head, ankles crossed. */
function loungePose(pose: Pose): void {
  pose.pitch = 1.0;
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    setJoint(pose, `upperArm${side}`, 0.3, 0, s * 2.25);
    setJoint(pose, `foreArm${side}`, 0.3, 0, s * 2.2);
  }
  // A negative spread brings a foot across the middle.
  leg(pose, 'L', 0.42, -0.2, -0.5, -0.09);
  leg(pose, 'R', 0.62, -0.42, -0.5, -0.09);
  setJoint(pose, 'spine', -0.2);
  setJoint(pose, 'neck', -0.4);
  setJoint(pose, 'head', -0.3);
}

const _lying = createPose();

/** The pose for any state without one of its own. `side` and `ahead` come from `FloatMotion`. */
export function movementPose(
  pose: Pose, snap: MotorSnapshot, time: number, side: number, ahead: number,
): void {
  if (snap.pose === 'idle') heroPose(pose, time);
  else if (snap.pose === 'run' || snap.pose === 'sprint') {
    glidePose(pose, time, ahead, snap.pose === 'sprint');
  } else if (snap.pose === 'jump') jumpPose(pose, snap.velocity.y);
  else if (snap.pose === 'crouch') crouchPose(pose);
  else if (snap.pose === 'slide') loungePose(pose);
  else fallPose(pose, time);

  const lie = Math.abs(side);
  if (lie < 1e-3) return;
  clearPose(_lying);
  lyingPose(_lying, time, side);
  blendPose(pose, _lying, Math.min(1, lie));
}
