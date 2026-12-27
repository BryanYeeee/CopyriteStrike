import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { createSim } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

/** J leading. `sword`: presses of 2. */
function setup(sword: number, at: [number, number, number] = [0, 0, -3], percent = 0) {
  const sim = createSim({ def: fnj });
  sim.place(0, 0, 0);
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
    { position: at, yawDeg: 180 }, { id: 'dummy', teamId: 'enemy' });
  const hits: { ability: string; damage: number }[] = [];
  const moves: string[] = [];
  const step = () => { sim.step(); dummy.tick(1 / 60); sim.combat.tickEffects(1 / 60); };
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { step(); each?.(); }
  };
  const until = (move: string, limit = 5) => {
    const from = moves.length;
    for (let i = 0; i < limit * 60 && !moves.slice(from).includes(move); i++) step();
    expect(moves.slice(from)).toContain(move);
  };
  const tap = (slot: 'primary' | 'secondary' | 'd1' | 'd2') => {
    sim.hold(`ability.${slot}`);
    step();
    sim.release(`ability.${slot}`);
  };
  sim.look.yaw = -Math.PI / 4; // the swap turns the camera 45° to the left
  run(0.2);
  tap('d1');
  sim.look.yaw = 0;
  run(0.4);
  for (let i = 0; i < sword; i++) { tap('d2'); run(0.3); }
  expect(sim.fighter.form()).toBe('j');
  sim.place(0, 0, 0);
  run(0.3);
  sim.combat.add(dummy);
  dummy.percent = percent;
  sim.events.on('combat:hit', (e) => { if (e.ability !== 'curse') hits.push({ ability: e.ability, damage: e.damage }); moves.push(`hit ${e.ability}`); });
  sim.events.on('ability:used', (e) => moves.push(e.ability + (e.variant ? ':' + e.variant : '')));
  const status = (slot: 'secondary' | 'd2') => sim.fighter.abilityStatus(slot)!;
  const gap = () => Math.hypot(dummy.position.x - sim.fighter.position.x, dummy.position.z - sim.fighter.position.z);
  return { sim, dummy, hits, moves, step, run, until, tap, status, gap };
}

it('runs his five strokes in order, with F answering on his sword', () => {
  const { sim, moves, run } = setup(1);
  sim.hold('ability.primary');
  run(1.2);
  const strokes = moves.filter((m) => m.startsWith('fnj.punch')).map((m) => m.slice(10, 17));
  expect(strokes.slice(0, 4)).toEqual(['flurry0', 'flurry1', 'flurry2', 'flurry3']);
  expect(moves.filter((m) => m.startsWith('fnj.slash:night')).length).toBeGreaterThan(2);
});

describe('F’s big attacks', () => {
  for (const percent of [0, 80, 200]) {
    it(`put them where J’s RMB wants them, at ${percent} %`, () => {
      const ball = setup(0, [0, 0, -3.5], percent);
      ball.sim.hold('ability.primary');
      ball.until('hit fnj.yank');
      expect(ball.moves.some((m) => m.startsWith('fnj.cue'))).toBe(false); // no ring, no prompt
      expect(ball.status('secondary').label).toBe('Ball');
      ball.run(0.25);
      expect(ball.gap()).toBeCloseTo(1.6, 0);
      expect(ball.dummy.hitstun).toBeGreaterThan(0);

      const bat = setup(2, [0, 0, -3.5], percent);
      bat.sim.hold('ability.primary');
      bat.until('fnj.crack:blood');
      let top = 0;
      bat.run(0.45, () => { top = Math.max(top, bat.dummy.position.y); });
      expect(bat.gap()).toBeLessThan(3.4);
      expect(top).toBeGreaterThan(1.5);
      bat.sim.release('ability.primary');
      bat.tap('secondary');
      bat.run(0.5);
      expect(bat.hits.at(-1)!.ability).toBe('fnj.slug');
    });
  }

  it('is haste with the night sword, and comes with nobody there', () => {
    const { sim, until, run } = setup(1, [0, 0, 60]);
    sim.hold('ability.primary');
    until('fnj.haste:on');
    run(0.05);
    const tags: string[] = [];
    sim.fighter.statusTags(tags);
    expect(tags).toContain('HASTE');
  });

  it('hastes again only once the last haste has run out, swinging on meanwhile', () => {
    const { sim, moves, run } = setup(1, [0, 0, 60]);
    const at: [string, number][] = [];
    sim.events.on('ability:used', (e) => { if (e.ability === 'fnj.haste') at.push([e.variant!, sim.motor.simTime]); });
    sim.hold('ability.primary');
    run(11);
    const casts = at.filter(([v]) => v === 'cast'), ends = at.filter(([v]) => v === 'end');
    expect(casts).toHaveLength(2);
    expect(casts[1]![1]).toBeGreaterThan(ends[0]![1]);
    expect(casts[1]![1] - ends[0]![1]).toBeLessThan(1);
    expect(moves.filter((m) => m.startsWith('fnj.slash:night')).length).toBeGreaterThan(20);
  });

  it('land before 1 hands the lead back, and F fights on', () => {
    for (const [sword, cue] of [[0, 'fnj.slash:snare'], [1, 'fnj.haste:cast'], [2, 'fnj.slash:cleave']] as const) {
      const { sim, until, step, tap, run, moves } = setup(sword, [0, 0, -3.5]);
      sim.hold('ability.primary');
      until(cue);
      step();
      tap('d1');
      expect(sim.fighter.form()).toBe('j');
      run(0.6);
      expect(moves).toContain(['hit fnj.yank', 'fnj.haste:on', 'fnj.crack:blood'][sword]);
      expect(sim.fighter.form()).toBeNull();
      const before = moves.length;
      run(1);
      expect(moves.slice(before).some((m) => /^fnj\.(slash|big)/.test(m))).toBe(true); // the demon beat is due J's bat
    }
  });

  it('has an early RMB wait for them', () => {
    const { sim, until, run, step, hits, moves } = setup(2, [0, 0, -3.5]);
    sim.hold('ability.primary');
    until('fnj.slash:cleave');
    step();
    sim.release('ability.primary');
    sim.hold('ability.secondary');
    step();
    sim.release('ability.secondary');
    expect(moves).not.toContain('fnj.big:twirl');
    run(0.9);
    expect(hits.map((h) => h.ability)).toContain('fnj.pop');
    expect(hits.at(-1)!.ability).toBe('fnj.slug');
  });
});

describe('RMB by hand', () => {
  it('has F bring them to the spinning ball while LMB is held too', () => {
    const { sim, run, moves, gap, hits } = setup(0, [0, 0, -12]);
    sim.hold('ability.secondary');
    run(0.2);
    sim.hold('ability.primary');
    let nearest = Infinity;
    run(2.5, () => { nearest = Math.min(nearest, gap()); });
    expect(moves).toContain('fnj.snare:yank');
    expect(moves).not.toContain('fnj.ball'); // still spinning
    expect(nearest).toBeLessThan(2);
    expect(hits.map((h) => h.ability)).toContain('fnj.spin');
  });

  it('spins the ball wider while held, throws it far, and always gets it back', () => {
    const { sim, dummy, hits, run, status } = setup(0, [0, 0, -2.4]);
    sim.hold('ability.secondary');
    run(0.25);
    expect(hits).toHaveLength(0); // still small
    run(0.7);
    expect(hits.filter((h) => h.ability === 'fnj.spin').length).toBeGreaterThan(1);
    dummy.follow(new Vector3(0, 0, -30));
    run(0.1);
    sim.release('ability.secondary');
    run(0.4);
    expect(hits.at(-1)).toMatchObject({ ability: 'fnj.throw', damage: 10 });
    run(0.6);
    expect(status('secondary').active).toBe(false);

    const empty = setup(0, [0, 0, 60]);
    empty.tap('secondary');
    empty.run(1.4);
    expect(empty.hits).toHaveLength(0);
    expect(empty.status('secondary').active).toBe(false);
  });

  it('grabs from afar and hammers, or slams the ground', () => {
    const { tap, run, hits, dummy } = setup(1, [0, 0, -14], 150);
    tap('secondary');
    run(0.55);
    expect(hits[0]).toMatchObject({ ability: 'fnj.hammer', damage: 9 });
    expect(dummy.position.length()).toBeLessThan(4);
    run(0.6);
    expect(hits.map((h) => h.ability)).toContain('fnj.slash'); // F answers it

    const empty = setup(1, [0, 0, 60]);
    empty.tap('secondary');
    empty.run(0.8);
    expect(empty.moves).toContain('fnj.crack');
  });

  it('bats harder the longer it is held', () => {
    const launch = (hold: number) => {
      const s = setup(2);
      s.sim.hold('ability.secondary');
      s.run(hold);
      s.sim.release('ability.secondary');
      s.run(0.4);
      expect(s.hits[0]!.ability).toBe('fnj.slug');
      return s.hits[0]!.damage;
    };
    expect(launch(0.1)).toBeLessThan(14.5);
    expect(launch(1.4)).toBeCloseTo(13 * 1.4);
  });

  it('is dropped when he is launched', () => {
    for (const sword of [0, 1, 2]) {
      const { sim, dummy, run, status } = setup(sword);
      sim.hold('ability.secondary');
      run(0.25);
      sim.fighter.launch(new Vector3(0, 8, 0), 0.6, 0);
      run(0.1);
      expect(status('secondary').active).toBe(false);
      expect(dummy.reel).toBeNull();
    }
  });
});

describe('hammer into demon blood', () => {
  for (const [percent, wait] of [[0, 0], [150, 0.35]] as const) {
    it(`has F cut whoever was hammered while they are stunned, at ${percent} %, 2 pressed ${wait} s after`, () => {
      const s = setup(1, [0, 0, -9], percent);
      s.tap('secondary');
      s.until('hit fnj.hammer');
      s.run(wait);
      expect(s.dummy.hitstun).toBeGreaterThan(0.6); // F's own answer doesn't break it
      s.tap('d2');
      const from = s.moves.length;
      let stun = 0;
      for (let i = 0; i < 90 && !s.moves.slice(from).includes('hit fnj.slash'); i++) { stun = s.dummy.hitstun; s.step(); }
      expect(s.hits.at(-1)).toMatchObject({ ability: 'fnj.slash', damage: 11 });
      expect(stun).toBeGreaterThan(0);
      expect(s.moves.some((m) => m.startsWith('fnj.punch'))).toBe(false); // without LMB
      s.run(1.2);
      expect(s.hits.filter((h) => h.damage === 11)).toHaveLength(1); // one swing
    });
  }

  it('is over once the moment has passed', () => {
    const s = setup(1, [0, 0, -9]);
    s.tap('secondary');
    s.run(2);
    s.tap('d2');
    const count = s.hits.length;
    s.run(1);
    expect(s.hits).toHaveLength(count);
  });
});

describe('bat into grass', () => {
  const batted = (percent = 80) => {
    const s = setup(2, [0, 0, -2.5], percent);
    s.tap('secondary');
    for (let i = 0; i < 60 && !s.hits.length; i++) s.step();
    expect(s.hits[0]!.ability).toBe('fnj.slug');
    return s;
  };

  it('snatches them out of the air and pulls them in front of J', () => {
    const { dummy, tap, run, hits, sim, status, gap } = batted();
    run(0.35);
    expect(dummy.position.y).toBeGreaterThan(1);
    expect(gap()).toBeGreaterThan(5);
    tap('d2');
    run(0.75);
    expect(hits.at(-1)!.ability).toBe('fnj.yank');
    expect(gap()).toBeCloseTo(1.6, 0);
    expect(dummy.reel).toBeNull();
    expect(sim.fighter.form()).toBe('j');
    run(0.3);
    expect(status('secondary').active).toBe(false);
  });

  it('slams and pins them instead while RMB is held, through a swap to F', () => {
    const { dummy, tap, run, sim, hits } = batted();
    run(0.3);
    tap('d2');
    run(0.1); // no need to press both at once
    sim.hold('ability.secondary');
    run(3);
    expect(hits.at(-1)!.ability).toBe('fnj.snare');
    expect(dummy.position.y).toBeLessThan(0.1);
    expect(dummy.reel).not.toBeNull();
    tap('d1');
    run(1);
    expect(sim.fighter.form()).toBeNull();
    expect(dummy.reel).not.toBeNull();
    sim.release('ability.secondary');
    run(0.1);
    expect(dummy.reel).toBeNull();
  });

  it('leaves none of the bat’s speed, or the hits they took pinned, for when they are let go', () => {
    const { dummy, tap, run, sim } = batted(150);
    run(0.3);
    tap('d2');
    sim.hold('ability.secondary');
    run(0.8);
    sim.hold('ability.primary');
    run(2);
    sim.release('ability.primary');
    run(0.6);
    const at = dummy.position.clone();
    sim.release('ability.secondary');
    run(0.5);
    expect(dummy.reel).toBeNull();
    expect(dummy.position.distanceTo(at)).toBeLessThan(0.1);
  });

  it('only works inside the window and the range', () => {
    const late = batted();
    late.run(1.3);
    late.tap('d2');
    late.run(0.6);
    expect(late.dummy.reel).toBeNull();
    const far = batted();
    far.run(0.2);
    far.dummy.follow(new Vector3(0, 5, -80));
    far.tap('d2');
    far.run(0.6);
    expect(far.dummy.reel).toBeNull();
  });
});
