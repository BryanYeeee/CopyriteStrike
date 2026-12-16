import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { george } from '../definition';
import { GroundPatchesAbility, MUD_PUDDLE, PATCHES_ID } from './GroundPatchesAbility';

beforeAll(async () => {
  await RAPIER.init();
});

const UP = new Vector3(0, 1, 0);
const WALL = new Vector3(1, 0, 0);

/** George on the flat with a wall 12 m ahead; a dummy `dummyAt` metres from his feet if given. */
function setup(dummyAt?: [number, number]) {
  const sim = createSim({ def: george, level: testLevel([box([0, 10, -12.5], [60, 20, 1])]) });
  sim.store.set('george.puddle', 'splashRadius', 3);
  sim.store.set('george.puddle', 'puddleDamage', 0); // the standing damage has its own tests
  const patches = sim.fighter.abilityModules.find((m) => m.id === PATCHES_ID) as GroundPatchesAbility;
  const dummy = dummyAt
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [dummyAt[0], 0, dummyAt[1]], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const splashes: { x?: number }[] = [];
  sim.events.on('ability:used', (e) => e.variant === 'splash' && splashes.push(e));
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) =>
    sim.run(s, () => {
      dummy?.tick(SIM_DT);
      each?.();
    });
  const puddles = () => patches.patches.all.filter((p) => p.alive && p.kind.id === MUD_PUDDLE);
  const jump = () => {
    sim.hold('jump');
    run(0.1);
    sim.release('jump');
    run(1.2);
  };
  return { sim, patches, dummy, run, puddles, splashes, jump };
}

describe('mud ball', () => {
  it('leaves a puddle on a wall, along its normal, that is not a floor', () => {
    const { sim, run, puddles } = setup();
    sim.look.pitch = 0.15; // the lob and gravity would drop a flat throw onto the floor first
    sim.hold('ability.primary');
    run(0.1);
    sim.release('ability.primary');
    run(1.5);
    const [p] = puddles();
    expect(p).toBeDefined();
    expect(p!.normal.z).toBeGreaterThan(0.99);
    expect(p!.position.z).toBeCloseTo(-12, 1);
    expect(p!.floor).toBe(false);
  });

  it('leaves a puddle on the floor when thrown down', () => {
    const { sim, run, puddles } = setup();
    sim.look.pitch = -0.35;
    sim.hold('ability.primary');
    run(0.1);
    sim.release('ability.primary');
    run(1);
    const [p] = puddles();
    expect(p!.normal.y).toBeGreaterThan(0.99);
    expect(p!.floor).toBe(true);
    expect(p!.position.y).toBeCloseTo(0.02, 2);
  });

  it('keeps throwing while held, at the throw interval', () => {
    const { sim, run } = setup();
    const throws: number[] = [];
    sim.events.on('ability:used', (e) => e.variant === 'throw' && throws.push(sim.motor.simTime));
    sim.hold('ability.primary');
    run(1.7);
    expect(throws.length).toBeGreaterThanOrEqual(4);
    expect(throws[1]! - throws[0]!).toBeCloseTo(0.4, 1);
  });

  it('hits an enemy for damage and leaves a puddle on the ground below it', () => {
    const { sim, dummy, run, puddles } = setup([0.3, -8]);
    sim.hold('ability.primary');
    run(0.1);
    sim.release('ability.primary');
    run(1.5);
    expect(dummy!.percent).toBeGreaterThan(0);
    const [p] = puddles();
    expect(p).toBeDefined();
    expect(p!.floor).toBe(true);
    expect(Math.abs(p!.position.z - dummy!.position.z)).toBeLessThan(5);
  });
});

describe('puddle splash', () => {
  it('splashes when he lands in his own floor puddle: once, spending it, hitting the dummy', () => {
    const { sim, patches, dummy, run, puddles, splashes, jump } = setup([2, 0]);
    patches.spawnPuddle(new Vector3(0, 0, 0), UP);
    jump();
    expect(splashes).toHaveLength(1);
    expect(puddles()).toHaveLength(0);
    expect(dummy!.percent).toBeGreaterThan(0);
    expect(sim.motor.snapshot.grounded).toBe(true);
    run(1);
    expect(splashes).toHaveLength(1);
  });

  it('splashes only one of several overlapping puddles per landing', () => {
    const { patches, splashes, puddles, jump } = setup();
    patches.spawnPuddle(new Vector3(0, 0, 0), UP);
    patches.spawnPuddle(new Vector3(0.3, 0, 0), UP);
    patches.spawnPuddle(new Vector3(-0.2, 0, 0.2), UP);
    jump();
    expect(splashes).toHaveLength(1);
    expect(puddles()).toHaveLength(2);
  });

  it('never splashes a wall puddle', () => {
    const { patches, splashes, puddles, jump } = setup();
    patches.spawnPuddle(new Vector3(0, 0.1, 0), WALL);
    jump();
    expect(splashes).toHaveLength(0);
    expect(puddles()).toHaveLength(1);
  });

  it('splashes a dummy in range exactly once per landing', () => {
    const { patches, dummy, splashes, jump } = setup([1.5, 0]);
    patches.spawnPuddle(new Vector3(0, 0, 0), UP);
    jump();
    const once = dummy!.percent;
    expect(splashes).toHaveLength(1);
    expect(once).toBeGreaterThan(0);
    expect(once).toBeLessThanOrEqual(7.01 * 3); // one splash, at most the full-fall bonus
  });

  it('does nothing for a dummy outside the splash radius', () => {
    const { patches, dummy, jump } = setup([5, 0]);
    patches.spawnPuddle(new Vector3(0, 0, 0), UP);
    jump();
    expect(dummy!.percent).toBe(0);
  });
});

describe('puddle lifecycle', () => {
  it('expires at its lifetime, and recycles the oldest past puddleMax', () => {
    const { sim, patches, run, puddles } = setup();
    for (let i = 0; i < 10; i++) {
      patches.spawnPuddle(new Vector3(i * 5, 0, 20), UP);
      run(0.1);
    }
    expect(puddles()).toHaveLength(8);
    expect(sim.store.sections({ owner: 'george' }).find((s) => s.key === 'george.puddle')!.values.puddleMax).toBe(8);
    run(5);
    expect(puddles()).toHaveLength(0);
  });

  it('is cleared on respawn', () => {
    const { sim, patches, puddles } = setup();
    patches.spawnPuddle(new Vector3(0, 0, 10), UP);
    expect(puddles()).toHaveLength(1);
    sim.fighter.respawn();
    expect(puddles()).toHaveLength(0);
  });
});

describe('standing in a puddle and falling into one', () => {
  it('hurts an enemy standing in a puddle, over time, and not one beside it', () => {
    const { sim, patches, dummy, run } = setup([1, 0]);
    sim.store.set('george.puddle', 'puddleDamage', 2);
    patches.spawnPuddle(new Vector3(0, 0, 0), UP);
    run(2);
    expect(dummy!.percent).toBeGreaterThanOrEqual(6);
    expect(dummy!.percent).toBeLessThan(14);
  });

  it('leaves a dummy outside the puddle alone', () => {
    const { sim, patches, dummy, run } = setup([8, 0]);
    sim.store.set('george.puddle', 'puddleDamage', 2);
    patches.spawnPuddle(new Vector3(0, 0, 0), UP);
    run(2);
    expect(dummy!.percent).toBe(0);
  });

  it('splashes bigger and harder the faster he lands', () => {
    const hit = (height: number) => {
      const { sim, patches, dummy, run } = setup([2.5, 0]);
      sim.place(0, height, 0);
      patches.spawnPuddle(new Vector3(0, 0, 0), UP);
      run(4);
      void sim;
      return dummy!.percent;
    };
    expect(hit(30)).toBeGreaterThan(hit(0.2) * 1.5);
  });
});
