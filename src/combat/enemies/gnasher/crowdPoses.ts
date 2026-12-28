// The rig's poses baked to a texture, so the GPU can animate the Gnashers too far off to pose one
// by one. The strides advance by ground covered, so their feet keep pace with it. Render only.
import { DataTexture, FloatType, Matrix4, NearestFilter, RGBAFormat, Vector3 } from 'three';
import { Gnasher } from './Gnasher';
import { bodySize, GnasherRig } from './GnasherRig';
import { strideLength } from './gait';
import type { GnasherTuning } from './tuning';

/** Pelvis, chest, head, jaw, three of tongue, then upper, lower and end of each limb. */
export const JOINTS = 19;
export const STEPS = 24;
/** The speeds the strides are baked at (m/s): a stalk upright, then a trot and a gallop on fours. */
const PACES = [2.6, 8, 18] as const;
/** It changes to the next pace above these speeds, and back below the second (m/s). */
const UP = [5.4, 13, Infinity], DOWN = [0, 4, 11];
/** The size of the body they are baked from. */
const BAKED = bodySize(0);
const CROUCH = PACES.length * STEPS;
const LEAPS = [0.03, 0.09, 0.15, 0.25];
const LEAP = CROUCH + 1;
const FLAILS = 8;
const FLAIL = LEAP + LEAPS.length;
export const FRAMES = FLAIL + FLAILS;

/** The stride for a body at `speed`, sticking with `pace` near the changeover. */
export function paceFor(speed: number, pace: number): number {
  while (speed > UP[pace]) pace++;
  while (speed < DOWN[pace]) pace--;
  return pace;
}

/** Strides a body of a given `size` turns over by covering `distance` at a pace. */
export function strides(distance: number, pace: number, size: number): number {
  return (distance * BAKED) / (size * strideLength(PACES[pace]));
}

/** The baked row that shows a Gnasher as it is now. */
export function frameFor(g: Gnasher, pace: number, stride: number, now: number): number {
  switch (g.phase) {
    case 'hunt': return pace * STEPS + Math.floor((stride - Math.floor(stride)) * STEPS) % STEPS;
    case 'leap': {
      let i = 0;
      while (i < LEAPS.length - 1 && g.clock > LEAPS[i]) i++;
      return LEAP + i;
    }
    case 'stun':
    case 'dead':
    case 'cling': return FLAIL + Math.floor((now * 3 + g.seed) * FLAILS) % FLAILS;
    default: return CROUCH;
  }
}

/** One row per frame, three texels (the rows of an affine matrix) per joint. */
export function bakePoses(): { texture: DataTexture; data: Float32Array } {
  const data = new Float32Array(FRAMES * JOINTS * 12);
  const inverse = new Matrix4(), local = new Matrix4(), at = new Vector3();
  const save = (rig: GnasherRig, row: number): void => {
    inverse.copy(rig.root).invert();
    const joints = [rig.pelvis, rig.chest, rig.head, rig.jaw, ...rig.tongue];
    for (const { upper, lower, end } of rig.limbs) joints.push(upper, lower, end);
    joints.forEach((joint, i) => {
      const e = local.multiplyMatrices(inverse, joint).elements;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) data[(row * JOINTS + i) * 12 + r * 4 + c] = e[c * 4 + r];
      }
    });
  };
  // A model to pose; nothing here reads its tuning.
  const stand = (): Gnasher => new Gnasher('bake', 0, 0, {} as GnasherTuning);

  PACES.forEach((speed, pace) => {
    const g = stand(), rig = new GnasherRig();
    g.phase = 'hunt';
    g.velocity.z = -speed;
    const step = strideLength(speed) / STEPS;
    at.set(0, 0, 0);
    rig.pose(g, at, 0, 0, 0.35, 0, true);
    // A few strides to settle into it, then one to keep.
    for (let i = 1; i < STEPS * 7; i++) {
      at.z -= step;
      rig.pose(g, at, 0, 0, 0.35, step / speed, false);
      if (i >= STEPS * 6) save(rig, pace * STEPS + (i % STEPS));
    }
  });

  const hold = (row: number, now: number, set: (g: Gnasher) => void): void => {
    const g = stand(), rig = new GnasherRig();
    set(g);
    at.set(0, 0, 0);
    for (let i = 0; i < 30; i++) rig.pose(g, at, 0, 0, now, 1 / 30, i === 0);
    save(rig, row);
  };
  hold(CROUCH, 0, (g) => { g.phase = 'crouch'; g.clock = 0.3; });
  LEAPS.forEach((clock, i) => hold(LEAP + i, 0, (g) => { g.phase = 'leap'; g.clock = clock; }));
  for (let i = 0; i < FLAILS; i++) {
    hold(FLAIL + i, (i / FLAILS) * (2 * Math.PI / 19), (g) => { g.phase = 'stun'; g.sinceHit = Infinity; });
  }

  const texture = new DataTexture(data, JOINTS * 3, FRAMES, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return { texture, data };
}
