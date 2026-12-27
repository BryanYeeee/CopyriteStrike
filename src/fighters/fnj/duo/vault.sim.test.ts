import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const states: string[] = [];
  sim.events.on('movement:stateChanged', (e) => states.push(e.to));
  const jump = (each?: () => void) => {
    sim.hold('jump');
    sim.run(0.05, each);
    sim.release('jump');
  };
  return { sim, states, jump };
}

for (const j of [false, true]) {
  it(`dips, then launches higher than a plain air jump, with ${j ? 'J' : 'F'} leading`, () => {
    const { sim, states, jump } = setup();
    if (j) { sim.hold('ability.d1'); sim.run(0.3); sim.releaseAll(); }
    jump();
    sim.run(0.25);
    const from = sim.fighter.position.y;
    const speeds: number[] = [];
    let apex = 0;
    const record = () => {
      speeds.push(sim.motor.velocity.y);
      apex = Math.max(apex, sim.fighter.position.y);
    };
    jump(record);
    sim.run(1, record);
    expect(states).toContain('fnj.vault');
    const lowest = speeds.indexOf(Math.min(...speeds.slice(0, 12)));
    expect(speeds[lowest]).toBeLessThan(0);
    expect(Math.max(...speeds)).toBeGreaterThan(15);
    expect(speeds.indexOf(Math.max(...speeds))).toBeGreaterThan(lowest);
    expect(apex - from).toBeGreaterThan(11 ** 2 / 64 + 1); // the shared air jump's height
    sim.run(1.5);
    expect(sim.fighter.grounded).toBe(true);
  });
}

it('ignores ground and coyote jumps, and spends the one air jump', () => {
  const { sim, states, jump } = setup();
  jump();
  sim.run(0.2);
  expect(states).not.toContain('fnj.vault');
  jump();
  sim.run(0.4);
  jump();
  sim.run(0.1);
  expect(states.filter((s) => s === 'fnj.vault')).toHaveLength(1);
});

it('ends cleanly when launched, respawned or swapped in the middle', () => {
  for (const interrupt of ['launch', 'respawn', 'swap'] as const) {
    const { sim, jump } = setup();
    jump();
    sim.run(0.2);
    jump();
    sim.run(0.05);
    expect(sim.motor.stateId).toBe('fnj.vault');
    if (interrupt === 'launch') sim.fighter.launch(new Vector3(4, 4, 0), 0.3, 0);
    if (interrupt === 'respawn') sim.fighter.respawn();
    if (interrupt === 'swap') { sim.hold('ability.d1'); sim.step(); sim.releaseAll(); }
    sim.run(3);
    expect(sim.motor.stateId).toBe('ground');
    expect(sim.fighter.form()).toBe(interrupt === 'swap' ? 'j' : null);
  }
});
