import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../../combat/dummy/TrainingDummy';
import { createSim } from '../../../../movement/testHarness';
import { fnj } from '../../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(percent = 0, distance = 1.8, scale = 1) {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: [0, 0, -distance], yawDeg: 180, scale }, { id: 'dummy', teamId: 'enemy' });
  sim.combat.add(dummy);
  dummy.percent = percent;
  /** Each hit, with the stun the target still had when it landed. */
  const hits: { ability: string; stun: number; launch: number }[] = [];
  let stun = 0;
  sim.events.on('combat:hit', (e) => {
    if (e.ability !== 'curse') hits.push({ ability: e.ability, stun, launch: e.launchSpeed });
  });
  const step = () => {
    stun = dummy.hitstun;
    sim.step();
    dummy.tick(1 / 60);
    sim.combat.tickEffects(1 / 60);
  };
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) step(); };
  const tap = (slot: 'primary' | 'secondary' | 'd1' | 'd2') => {
    sim.hold(`ability.${slot}`);
    step();
    sim.release(`ability.${slot}`);
  };
  const untilSlam = () => {
    for (let i = 0; i < 300 && !hits.some((h) => h.ability === 'fnj.hammer'); i++) step();
    expect(hits.at(-1)?.ability).toBe('fnj.hammer');
  };
  tap('d2');
  run(0.3);
  return { sim, dummy, hits, step, run, tap, untilSlam };
}

describe('the hammer', () => {
  for (const [percent, scale] of [[0, 1], [250, 1], [0, 2.2]] as const) {
    it(`leaves them 2 m in front of F, stunned, at ${percent} % and ${scale}× size`, () => {
      const { sim, dummy, untilSlam, step } = setup(percent, 1.8, scale);
      sim.hold('ability.primary');
      untilSlam();
      const at = dummy.position.clone();
      expect(at.x - sim.fighter.position.x).toBeCloseTo(0, 1);
      expect(sim.fighter.position.z - at.z).toBeCloseTo(2, 1);
      expect(dummy.hitstun).toBeCloseTo(0.85);
      // The night sword keeps hurting them, but neither moves them nor changes the stun.
      const before = dummy.percent;
      let last = dummy.hitstun;
      let feet = sim.fighter.position.z;
      while (dummy.hitstun > 0) {
        step();
        expect(Math.abs(sim.fighter.position.z - feet)).toBeLessThan(0.2); // F glides in
        feet = sim.fighter.position.z;
        expect(dummy.hitstun).toBeLessThanOrEqual(last);
        last = dummy.hitstun;
        expect(Math.hypot(dummy.position.x - at.x, dummy.position.z - at.z)).toBeLessThan(0.06); // ground contact drifts a few cm/s
      }
      expect(dummy.percent).toBeGreaterThan(before);
    });
  }

  it('is thrown again after a full run-up, and lets go if the pair are hit', () => {
    const { sim, dummy, run, untilSlam } = setup();
    sim.hold('ability.primary');
    for (let i = 0; i < 200 && !dummy.reel; i++) run(1 / 60);
    expect(dummy.reel).not.toBeNull();
    sim.fighter.launch(new Vector3(0, 2, 0), 0.2, 0);
    run(0.05);
    expect(dummy.reel).toBeNull();
    dummy.reset();
    sim.releaseAll();
    run(1);
    sim.place(0, 0, 0);
    sim.hold('ability.primary');
    untilSlam();
  });

  it('still slams the ground on its beat with nobody to grab', () => {
    const { sim, hits, run } = setup(0, 30);
    const moves: string[] = [];
    sim.events.on('ability:used', (e) => moves.push(e.ability));
    sim.hold('ability.primary');
    run(2.5);
    expect(hits).toEqual([]);
    expect(moves).toContain('fnj.crack');
    expect(moves.filter((m) => m === 'fnj.punch').length).toBeGreaterThanOrEqual(4);
  });
});

describe('the sandwich, night → demon', () => {
  const firstDemon = (delay: number, hasted: boolean) => {
    const { sim, hits, run, tap, untilSlam } = setup();
    if (hasted) { tap('secondary'); run(0.4); }
    sim.hold('ability.primary');
    untilSlam();
    run(delay);
    const from = hits.length;
    tap('d2');
    run(1);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Demon sword');
    return hits.slice(from).find((h) => h.ability === 'fnj.slash' && h.launch > 0)!;
  };

  it('lands the demon sword on a stunned enemy when 2 is pressed on the slam', () => {
    expect(firstDemon(0, false).stun).toBeGreaterThan(0);
  });

  it('remembers 2 pressed while J is winding up, and swaps as he lands it', () => {
    const { sim, hits, run, tap, step, untilSlam } = setup();
    let grabbed = false;
    sim.events.on('ability:used', (e) => { grabbed ||= e.ability === 'fnj.big'; });
    sim.hold('ability.primary');
    for (let i = 0; i < 300 && !grabbed; i++) step();
    tap('d2');
    run(0.2);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Night sword');
    untilSlam();
    const from = hits.length;
    run(0.8);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Demon sword');
    expect(hits.slice(from).find((h) => h.ability === 'fnj.slash')!.stun).toBeGreaterThan(0);
  });

  it('has F hold off until J is done, and lights up 2', () => {
    const { sim, run, step } = setup();
    const log: string[] = [];
    sim.events.on('ability:used', (e) => { if (['fnj.big', 'fnj.slash', 'fnj.cue'].includes(e.ability)) log.push(e.ability); });
    sim.hold('ability.primary');
    for (let i = 0; i < 300 && !log.includes('fnj.cue'); i++) step();
    expect(log.slice(log.indexOf('fnj.big'))).toEqual(['fnj.big', 'fnj.big', 'fnj.cue']);
    step();
    expect(sim.fighter.abilityStatus('d2')).toMatchObject({ label: 'Swap!', active: true });
    run(0.4);
    expect(sim.fighter.abilityStatus('d2')?.label).toBe('Night sword');
    expect(log.at(-1)).toBe('fnj.slash'); // nobody swapped: he carries on
  });

  it('is too late 0.3 s after the slam, unless F is hasted', () => {
    expect(firstDemon(0.3, false).stun).toBe(0);
    expect(firstDemon(0.3, true).stun).toBeGreaterThan(0);
  });
});
