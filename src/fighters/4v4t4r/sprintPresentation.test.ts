import { expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { createSnapshot } from '../../movement/snapshot';
import { ProceduralRig } from '../../presentation/ProceduralRig';
import { avatarParts, GOLD } from './look';
import { ElementMovementView } from './vfx/ElementMovementView';

it.each(['fire', 'water', 'earth'] as const)('only shows %s sprint effects during sprint', element => {
  const rig = new ProceduralRig(avatarParts(), GOLD);
  const effects = new ElementMovementView();
  const snap = createSnapshot();
  snap.velocity.z = -12;
  const visible = (sprinting: boolean) => {
    // Fire glides on its flames at a run too.
    snap.pose = sprinting ? 'sprint' : element === 'fire' ? 'idle' : 'run';
    snap.sprintHeld = snap.sprintConfirmed = sprinting;
    effects.update(snap, element, SIM_DT, rig);
    return effects.root.children.some(child => child.visible);
  };
  expect(visible(false)).toBe(false);
  expect(visible(true)).toBe(true);
  expect(visible(false)).toBe(false);
  effects.dispose();
  rig.dispose();
});
