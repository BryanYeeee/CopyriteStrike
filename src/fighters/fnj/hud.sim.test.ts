import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../combat/dummy/TrainingDummy';
import { createSim } from '../../movement/testHarness';
import type { AbilitySlot } from '../types';
import { fnj } from './definition';

beforeAll(async () => { await RAPIER.init(); });

const SLOTS = ['primary', 'secondary', 'd1', 'd2', 'd3', 'd4'] as const satisfies readonly AbilitySlot[];

function setup(leader: 'f' | 'j', swaps = 0, at: [number, number, number] = [0, 0, -40]) {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: at, yawDeg: 180 }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step(); dummy.tick(1 / 60); sim.combat.tickEffects(1 / 60); each?.(); }
  };
  const tap = (slot: typeof SLOTS[number]) => { sim.hold(`ability.${slot}`); run(1 / 60); sim.release(`ability.${slot}`); };
  const label = (slot: AbilitySlot) => sim.fighter.abilityStatus(slot)!.label;
  const labels = () => SLOTS.map(label);
  const tags = () => { const out: string[] = []; sim.fighter.statusTags(out); return out; };
  run(0.2);
  if (leader === 'j') { sim.look.yaw = -Math.PI / 4; tap('d1'); sim.look.yaw = 0; run(0.4); sim.place(0, 0, 0); run(0.3); }
  for (let i = 0; i < swaps; i++) { tap('d2'); run(0.3); }
  return { sim, dummy, run, tap, label, labels, tags };
}

describe('what each button says', () => {
  it.each([
    ['f', 0, ['Whip', 'Snare', 'Be J', 'Grass sword', 'Aww Yeah', 'Suit']],
    ['f', 1, ['Slash', 'Haste', 'Be J', 'Night sword', 'Aww Yeah', 'Suit']],
    ['f', 2, ['Hack', 'Cleave', 'Be J', 'Demon sword', 'Aww Yeah', 'Suit']],
    ['j', 0, ['Punch', 'Ball', 'Be F', 'Spiky ball', 'Launch F', 'Blue']],
    ['j', 1, ['Punch', 'Hammer', 'Be F', 'Hammer', 'Launch F', 'Blue']],
    ['j', 2, ['Punch', 'Bat', 'Be F', 'Bat', 'Launch F', 'Blue']],
  ] as const)('%s leading, pair %i', (leader, swaps, expected) => {
    expect(setup(leader, swaps).labels()).toEqual(expected);
  });

  it('F pinning someone: J punches, and letting go frees them', () => {
    const { sim, run, labels } = setup('f', 0, [0, 0, -6]);
    sim.hold('ability.secondary');
    run(1.5);
    expect(labels().slice(0, 2)).toEqual(['Pummel', 'Release']);
  });

  it('J spinning the ball: LMB is F, and letting go throws it', () => {
    const { sim, run, labels } = setup('j');
    sim.hold('ability.secondary');
    run(0.6);
    expect(labels().slice(0, 2)).toEqual(['Whip', 'Throw']);
  });

  it('charging a cleave, or the bat', () => {
    for (const [leader, text] of [['f', 'Release'], ['j', 'Swing']] as const) {
      const { sim, run, label } = setup(leader, 2);
      sim.hold('ability.secondary');
      run(0.5);
      expect(label('secondary')).toBe(text);
    }
  });

  it('the launch: fire or let down, then only 1', () => {
    const { run, tap, labels, tags, sim } = setup('j');
    sim.look.pitch = 0.6;
    sim.hold('ability.d3');
    run(1 / 60);
    sim.release('ability.d3');
    run(1);
    expect(labels()).toEqual(['Fire!', 'Cancel', '—', '—', 'Cancel', '—']);
    expect(tags()).toEqual(['LAUNCH']);
    tap('primary');
    run(0.5);
    expect(labels()).toEqual(['—', '—', 'Be F', '—', '—', '—']);
  });

  it('the forms have their own buttons, look and tag', () => {
    const suit = setup('f');
    suit.tap('d4');
    suit.run(3);
    expect(suit.labels()).toEqual(['Left', 'Right', '—', '—', '—', 'Split up']);
    expect([suit.sim.fighter.form(), suit.sim.fighter.hudTheme()!.key, suit.tags()]).toEqual(['suit', 'fnj-suit', ['SUIT']]);
    expect(suit.sim.fighter.controlHint('jump')).toBe('Hold: elbow drop');
    const blue = setup('j');
    blue.tap('d4');
    blue.run(0.5);
    expect(blue.labels()).toEqual(['Flurry', 'Arms', '—', '—', '—', 'Go home']);
    expect([blue.sim.fighter.form(), blue.sim.fighter.hudTheme()!.key, blue.tags()]).toEqual(['blue', 'fnj-blue', ['BLUE']]);
    expect(blue.sim.fighter.controlHint('slide')).toBe('Down');
  });
});

it('the accent follows whoever leads', () => {
  expect(setup('f').sim.fighter.hudTheme()!.key).toBe('fnj-f');
  expect(setup('j').sim.fighter.hudTheme()!.key).toBe('fnj-j');
});

it('haste shows on the card and drains its bar', () => {
  const { sim, run, tap, tags } = setup('f', 1);
  tap('secondary');
  run(1);
  const first = sim.fighter.abilityStatus('secondary')!.progress!;
  expect(tags()).toEqual(['HASTE']);
  run(1);
  expect(sim.fighter.abilityStatus('secondary')!.progress).toBeLessThan(first);
});

describe('2 flashes when it is time to swap', () => {
  it('counts to the big attack, then flashes in the next sword’s colour until the moment is gone', () => {
    const { sim, run } = setup('f', 0, [0, 0, -5]);
    const counts = new Set<number>();
    let flashed = 0;
    sim.hold('ability.primary');
    run(6, () => {
      const lmb = sim.fighter.abilityStatus('primary')!, two = sim.fighter.abilityStatus('d2')!;
      if (lmb.progress) counts.add(lmb.progress);
      if (!two.urgent) return;
      flashed++;
      expect(two.label).toBe('Swap!');
    });
    expect(counts.size).toBeGreaterThan(2);
    expect(flashed).toBeGreaterThan(5);
    sim.release('ability.primary');
    run(3);
    expect(sim.fighter.abilityStatus('d2')!.urgent).toBeFalsy();
  });

  it('after J’s bat hits, 2 sends F to catch them', () => {
    const { sim, run, tap } = setup('j', 2, [0, 0, -2.5]);
    tap('secondary');
    const seen = new Set<string>();
    run(2.5, () => { const two = sim.fighter.abilityStatus('d2')!; if (two.urgent) seen.add(two.label); });
    expect([...seen]).toEqual(['Catch!']);
  });
});
