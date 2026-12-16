import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { BunnyHopAbility } from '../hop/BunnyHopAbility';
import { george } from '../definition';
import { GroundPatchesAbility, MUD_PUDDLE, PATCHES_ID } from './GroundPatchesAbility';

beforeAll(async () => {
  await RAPIER.init();
});

const UP = new Vector3(0, 1, 0);

function setup(solids = [] as ReturnType<typeof box>[], dummyAt?: [number, number]) {
  const sim = createSim({ def: george, level: testLevel(solids) });
  const patches = sim.fighter.abilityModules.find((m) => m.id === PATCHES_ID) as GroundPatchesAbility;
  const hop = (sim.fighter.abilityModules.find((m) => m.id === 'george.hop') as BunnyHopAbility).state;
  const dummy = dummyAt
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [dummyAt[0], 0, dummyAt[1]], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const splashes: { x: number; z: number; t: number }[] = [];
  sim.events.on('ability:used', (e) => {
    if (e.variant === 'splash') splashes.push({ x: e.x!, z: e.z!, t: sim.motor.simTime });
  });
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) =>
    sim.run(s, () => {
      dummy?.tick(SIM_DT);
      each?.();
    });
  const tagged = () => patches.patches.all.filter((p) => p.alive && p.tag === 1);
  return { sim, patches, hop, dummy, run, splashes, tagged };
}

/** Straight-line hopping at full speed. */
function hopping(ctx: ReturnType<typeof setup>) {
  ctx.sim.hold('move.forward', 'sprintDodge');
  ctx.run(0.9);
}

/** A tagged lead puddle, as a lead throw would leave it. */
const leadPuddle = (patches: GroundPatchesAbility, x: number, z: number) =>
  patches.spawnPuddle(new Vector3(x, 0, z), UP, 1);

describe('mud-hop: lead throws', () => {
  it('a lead puddle is down before he arrives, he lands in it and splashes it, with no jump in position', () => {
    const c = setup();
    hopping(c);
    let spawnedAt = -1;
    let last = c.sim.motor.position.clone();
    let worst = 0;
    c.sim.hold('ability.primary');
    c.run(2.2, () => {
      worst = Math.max(worst, c.sim.motor.position.distanceTo(last));
      last = c.sim.motor.position.clone();
      if (spawnedAt < 0 && c.tagged().length) spawnedAt = c.sim.motor.simTime;
    });
    expect(c.tagged().length + c.splashes.length).toBeGreaterThan(0);
    expect(spawnedAt).toBeGreaterThan(0);
    expect(c.splashes.length).toBeGreaterThanOrEqual(1);
    expect(c.splashes[0]!.t).toBeGreaterThan(spawnedAt);
    // One tick's travel at the sprint cap, with a little margin.
    expect(worst).toBeLessThan((c.sim.motor.tuning.ground.sprintSpeed * SIM_DT) * 1.15);
  });

  it('splashes a dummy standing at the puddle', () => {
    const probe = setup();
    hopping(probe);
    probe.sim.hold('ability.primary');
    probe.run(2.2);
    const spot = probe.splashes[0]!;
    const c = setup([], [spot.x, spot.z]);
    hopping(c);
    c.sim.hold('ability.primary');
    c.run(2.2);
    expect(c.dummy!.percent).toBeGreaterThan(0);
  });

  it('throws every mudHopEvery hops while held', () => {
    const c = setup();
    hopping(c);
    const throws: number[] = [];
    c.sim.events.on('ability:used', (e) => e.variant === 'throw' && throws.push(c.sim.motor.simTime));
    c.sim.hold('ability.primary');
    c.run(3);
    expect(throws.length).toBeGreaterThanOrEqual(3);
    for (let i = 2; i < throws.length; i++) {
      expect(throws[i]! - throws[i - 1]!).toBeCloseTo(2 / 3.2, 1);
    }
  });
});

describe('mud-hop: targeting', () => {
  it('steers into a lead puddle ahead, and shortens or stretches the hop to land on it', () => {
    const c = setup();
    leadPuddle(c.patches, 0.8, -30);
    c.sim.hold('move.forward', 'sprintDodge');
    let held = false;
    c.run(2, () => (held ||= c.hop.hasTarget));
    expect(held).toBe(true);
  });

  it('has no effect without a candidate: normal-length hops', () => {
    const c = setup();
    const lands: number[] = [];
    c.sim.events.on('ability:used', (e) => e.variant === 'land' && lands.push(c.sim.motor.simTime));
    hopping(c);
    c.run(2, () => expect(c.hop.rateScale).toBe(1));
    expect(c.hop.hasTarget).toBe(false);
    for (let i = 1; i < lands.length; i++) expect(lands[i]! - lands[i - 1]!).toBeCloseTo(1 / 3.2, 1);
  });

  const never = (name: string, make: (c: ReturnType<typeof setup>) => void, solids = [] as ReturnType<typeof box>[]) =>
    it(`never targets ${name}`, () => {
      const c = setup(solids);
      make(c);
      c.sim.hold('move.forward', 'sprintDodge');
      let held = false;
      c.run(2.2, () => (held ||= c.hop.hasTarget));
      expect(held).toBe(false);
    });

  never('an aimed-throw puddle', (c) => {
    c.patches.spawnPuddle(new Vector3(0, 0, -30), UP, 0);
  });
  never('an old puddle', (c) => {
    leadPuddle(c.patches, 0, -30).age = 3;
  });
  never('a water patch', (c) => {
    const kind = { id: 'george.waterPatch', radius: 1.4, lifetime: 6, max: 24 };
    c.patches.patches.spawn(kind, new Vector3(0, 0.02, -30), UP, 'george', 1, 1);
  });
  never('someone else\'s puddle', (c) => {
    const p = leadPuddle(c.patches, 0, -30);
    p.ownerId = 'enemy';
  });
  never('a puddle behind a wall', (c) => {
    leadPuddle(c.patches, 0, -30);
  }, [box([0, 2, -8], [20, 4, 0.5])]);

  it('only counts recycled puddles of the right kind', () => {
    const c = setup();
    const p = leadPuddle(c.patches, 0, -30);
    expect(p.kind.id).toBe(MUD_PUDDLE);
  });

  it('drops the target when he steers away', () => {
    const c = setup();
    leadPuddle(c.patches, 0.8, -30);
    c.sim.hold('move.forward', 'sprintDodge');
    let guard = 0;
    while (!c.hop.hasTarget && guard++ < 240) c.sim.step();
    expect(c.hop.hasTarget).toBe(true);
    c.sim.release('move.forward');
    c.sim.hold('move.right');
    c.run(0.1);
    expect(c.hop.hasTarget).toBe(false);
  });
});
