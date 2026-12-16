import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';
import { AVATAR_ICONS } from './icons';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 0, 0);
  const run = (seconds: number) => sim.run(seconds);
  const tap = (action: 'ability.d1' | 'ability.d4') => {
    sim.hold(action);
    run(SIM_DT);
    sim.release(action);
    run(0.1);
  };
  const label = (slot: 'primary' | 'secondary' | 'd1') => sim.fighter.abilityStatus(slot)!.label;
  run(0.2);
  return { sim, run, tap, label };
}

it('captions each element and shows jet fuel only in Air', () => {
  const { sim, tap, label } = setup();
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push([label('d1'), label('primary'), label('secondary'), sim.fighter.jumpMeter() === null]);
    tap('ability.d1');
  }
  expect(seen).toEqual([
    ['Air', 'Wind Slash', 'Inhale', false],
    ['Water', 'Wave', 'Freeze', true],
    ['Earth', 'Raise Wall 0/4', 'Launch Wall', true],
    ['Fire', 'Fire Punch', 'Fire Clap', true],
  ]);
});

it('previews the next element, or the previous while Ctrl is held', () => {
  const { sim, run } = setup();
  expect(sim.fighter.abilityStatus('d1')!.sub).toBe(AVATAR_ICONS.water);
  sim.hold('slide');
  run(0.1);
  expect(sim.fighter.abilityStatus('d1')!.sub).toBe(AVATAR_ICONS.fire);
});

it('takes the Avatar theme, badges, ammo and shoulder camera, then gives them back', () => {
  const { sim, run, tap, label } = setup();
  const theme = () => sim.fighter.hudTheme()!.key;
  expect(sim.fighter.cameraShift()).toBeNull();
  tap('ability.d4');
  run(1);
  expect(theme()).toBe('avatar-state');
  expect(label('d1')).toBe('Avatar');
  expect(label('primary')).toBe('Elements');
  expect(sim.fighter.abilityStatus('primary')!.progress).toBe(1);
  expect(sim.fighter.cameraShift()!.shoulder).toBeGreaterThan(1);
  expect(sim.fighter.jumpMeter()).toBeNull();
  tap('ability.d4');
  expect(theme()).toBe('avatar-air');
  expect(sim.fighter.cameraShift()).toBeNull();
});
