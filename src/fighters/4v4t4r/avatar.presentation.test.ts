import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { ProceduralRig } from '../../presentation/ProceduralRig';
import { createPose } from '../../presentation/pose';
import { AvatarEyes } from './avatar/eyes';
import { AvatarRings } from './avatar/AvatarRings';
import { AvatarView } from './avatar/AvatarView';
import { floatPose } from './avatar/poses';
import { avatarSection } from './avatar/tuning';
import { avatarParts, GOLD } from './look';

const tuning = Object.fromEntries(
  Object.entries(avatarSection.params).map(([key, p]) => [key, p.def]),
) as unknown as import('./avatar/tuning').AvatarTuning;

it('shows the ball and rings while on, bursts, then hides', () => {
  const view = new AvatarView();
  const rings = new AvatarRings(tuning);
  rings.fill();
  const step = (risen: number | null, seconds: number) => {
    for (let t = 0; t < seconds; t += SIM_DT) view.update(rings, tuning, new Vector3(), 0, t, risen, SIM_DT);
  };
  step(null, 0.1);
  expect(view.root.visible).toBe(false);
  step(1, 0.2);
  expect(view.root.visible).toBe(true);
  step(null, 0.1);
  expect(view.root.visible).toBe(true);
  step(null, 1);
  expect(view.root.visible).toBe(false);
  view.dispose();
});

it('lights her eyes and fades them out', () => {
  const rig = new ProceduralRig(avatarParts(), GOLD);
  const eyes = new AvatarEyes(rig);
  eyes.lit = true;
  eyes.update(SIM_DT);
  expect(eyes.visible).toBe(true);
  eyes.lit = false;
  eyes.update(0.1);
  expect(eyes.visible).toBe(true);
  eyes.update(0.3);
  expect(eyes.visible).toBe(false);
  eyes.dispose();
  rig.dispose();
});

it('leans into flight', () => {
  const pose = createPose();
  floatPose(pose, 0, 0.5, 0);
  expect(pose.pitch).toBeCloseTo(-0.5);
});
