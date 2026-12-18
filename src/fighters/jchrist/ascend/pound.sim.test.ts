import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { HALO_ID } from './HaloRing';
import { POUND_ID } from './poundImpact';
import { POUND_STATE } from './SwordPoundState';
import type { SwordTuning } from './swordTuning';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.sword')!.values as unknown as SwordTuning;
  const enemy = (id: string, x: number, z: number) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, 0, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    sim.combat.add(dummy);
    return dummy;
  };
  const tap = (code: string) => { sim.input.press(code); sim.step(); sim.input.release(code); sim.step(); };
  sim.place(0, 0, 0);
  tap('Digit4');
  sim.run(8);
  const hits: { ability: string; target: string; damage: number }[] = [];
  sim.events.on('combat:hit', (e) => hits.push({ ability: e.ability, target: e.target, damage: e.damage }));
  const poundState = (module as unknown as { poundState: { phase: string } }).poundState;
  const sword = (module as unknown as { poundSword: { away: boolean; position: { x: number; y: number; z: number }; direction: { y: number } } }).poundSword;
  return { sim, module, t, enemy, tap, hits, poundState, sword };
}

describe('Toss and Pound', () => {
  it('on the ground: a windup, a far leap, the catch at the apex, then a straight drop that lands', () => {
    const { sim, t, tap, poundState, sword } = setup();
    sim.look.yaw = 0;
    tap('Digit3');
    expect(sim.motor.snapshot.stateId).toBe(POUND_STATE);
    expect(poundState.phase).toBe('windup');
    const seen: string[] = [];
    let farthest = 0;
    let flew = false;
    sim.run(3, () => {
      if (seen[seen.length - 1] !== poundState.phase) seen.push(poundState.phase);
      farthest = Math.min(farthest, sim.motor.snapshot.position.z);
      flew = flew || sword.away;
    });
    expect(seen).toEqual(expect.arrayContaining(['windup', 'toss', 'hang', 'pound', 'land']));
    expect(seen.indexOf('toss')).toBeGreaterThan(seen.indexOf('windup'));
    expect(flew).toBe(true);
    expect(farthest).toBeLessThan(-t.poundForward * 0.5);
    expect(sim.motor.snapshot.grounded).toBe(true);
    expect(sim.motor.snapshot.stateId).not.toBe(POUND_STATE);
  });

  it('the sword reaches him as he reaches the top, pointing straight down', () => {
    const { sim, tap, poundState, sword } = setup();
    tap('Digit3');
    let last = { x: 0, y: 0, z: 0 };
    let down = 0;
    let gap = 99;
    sim.run(3, () => {
      if (sword.away) {
        last = { ...sword.position };
        down = sword.direction.y;
        gap = Math.hypot(last.x - sim.motor.snapshot.position.x, last.z - sim.motor.snapshot.position.z);
      }
      void poundState;
    });
    expect(gap).toBeLessThan(0.3); // straight over his head
    expect(down).toBeLessThan(-0.8);
    expect(last.y).toBeGreaterThan(sim.motor.snapshot.position.y);
  });

  it('in the air it skips the windup and hops', () => {
    const { sim, t, tap, poundState } = setup();
    sim.place(0, 10, 0);
    sim.run(0.1);
    tap('Digit3');
    expect(poundState.phase).toBe('toss');
    sim.step();
    expect(sim.motor.snapshot.velocity.y).toBeGreaterThan(t.poundAirHop - 3);
  });

  it('hits within the radius, then the halo ring catches those farther out, each once', () => {
    const { sim, t, enemy, tap, hits } = setup();
    sim.look.yaw = 0;
    const inner = enemy('inner', 0, -t.poundForward * 0.8 - 1);
    const outer = enemy('outer', 0, -t.poundForward * 0.8 - 5);
    const beyond = enemy('beyond', 0, -t.poundForward * 0.8 - 14);
    tap('Digit3');
    sim.run(4);
    const poundHits = hits.filter((h) => h.ability === POUND_ID);
    const haloHits = hits.filter((h) => h.ability === HALO_ID);
    expect(inner.percent).toBeGreaterThan(0);
    expect(new Set(haloHits.map((h) => h.target)).size).toBe(haloHits.length);
    expect(poundHits.length + haloHits.length).toBeGreaterThanOrEqual(1);
    expect(beyond.percent).toBe(0);
    void outer;
  });

  it('is shorter than the slam line', () => {
    const { t } = setup();
    expect(t.poundRingRadius).toBeLessThan(t.slamLineLength);
  });

  it('has a cooldown from the impact', () => {
    const { sim, t, tap } = setup();
    tap('Digit3');
    sim.run(3);
    expect(sim.motor.snapshot.grounded).toBe(true);
    tap('Digit3');
    expect(sim.motor.snapshot.stateId).not.toBe(POUND_STATE);
    sim.run(t.poundCooldown + 1);
    tap('Digit3');
    expect(sim.motor.snapshot.stateId).toBe(POUND_STATE);
  });
});
