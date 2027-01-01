import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { registerCommonSections } from '../../../config/sections';
import { TuningStore } from '../../../config/TuningStore';
import { SIM_DT } from '../../../core/constants';
import { fnj } from '../../../fighters/fnj/definition';
import { spidass } from '../../../fighters/spidass/definition';
import type { FighterDefinition } from '../../../fighters/types';
import { createSim, testLevel } from '../../../movement/testHarness';
import { installArena, SPAWN } from '../../../world/colosseum/layout';
import { mulberry32 } from '../../../world/levelKit';
import { FOOT } from './anatomy';
import { RattlesnakeJake } from './RattlesnakeJake';

beforeAll(async () => { await RAPIER.init(); });

/** He is all out of the sand, and neither rushes nor shoots. */
function setup(seed: number, def: FighterDefinition, speed = 25) {
  const level = testLevel([], SPAWN);
  level.solids = [];
  const sim = createSim({ level, def });
  installArena(sim.physics, sim.anchors);
  sim.place(20, 0, 60);
  const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).jake;
  tuning.rushEvery = tuning.fireEvery = 999;
  const jake = new RattlesnakeJake(sim.combat, sim.events, sim.physics, tuning, mulberry32(seed));
  const tick = () => jake.tick(SIM_DT, sim.fighter, false, (d) => sim.motor.carry(d));
  jake.spawn(sim.fighter);
  sim.run(21, tick);
  tuning.speed = speed;
  sim.run(1, tick);
  return { sim, jake, tick };
}

it('lets you hop onto the end of his tail with one jump and run up him', () => {
  const at = new Vector3(), way = new Vector3();
  for (const [seed, back, side] of [[1, FOOT - 20, -1], [2, FOOT - 12, 1], [4, FOOT - 6, -1]] as const) {
    const { sim, jake, tick } = setup(seed, spidass);
    jake.spine.heading(back, way).setY(0).normalize();
    jake.spine.at(back, at);
    // From the sand beside him, straight at his side.
    const x = way.z * side, z = -way.x * side;
    sim.place(at.x + x * 6, 0, at.z + z * 6);
    sim.look.yaw = Math.atan2(x, z);
    sim.hold('move.forward');
    sim.run(0.15, tick);
    sim.hold('jump');
    sim.run(0.6, () => { if (!jake.ridden) tick(); });
    expect(jake.ridden).toBe(true);
    sim.release('jump');
    const ahead = () => sim.fighter.position.distanceTo(jake.spine.at(200, at));
    const from = ahead();
    let aboard = 0;
    sim.run(5, () => {
      let near = Infinity, seat = back;
      for (let b = 200; b < FOOT + 10; b += 2) {
        const gap = jake.spine.at(b, at).distanceTo(sim.fighter.position);
        if (gap < near) [near, seat] = [gap, b];
      }
      jake.spine.heading(seat, way);
      sim.look.yaw = Math.atan2(-way.x, -way.z);
      tick();
      if (jake.ridden) aboard++;
    });
    expect(aboard).toBeGreaterThan(270);
    expect(ahead()).not.toBeCloseTo(from, 0);
  }
}, 30000);

it('carries both of F&J: the one you do not control keeps its place on his back', () => {
  const at = new Vector3(), off = new Vector3(), last = new Vector3();
  // The second is faster than a partner can run.
  for (const [seed, back, speed] of [[1, 100, 25], [4, 150, 42]] as const) {
    const { sim, jake, tick } = setup(seed, fnj, speed);
    jake.spine.at(back, at);
    sim.place(at.x, at.y + jake.spine.radius(back) + 0.5, at.z);
    sim.run(0.7, tick);
    const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
    const j = view.root.getObjectByName('J')!;
    let frames = 0;
    sim.run(3, () => {
      tick();
      for (const alpha of [0.25, 0.75]) {
        const snap = sim.motor.interpolate(alpha);
        view.update(snap, SIM_DT / 2);
        off.subVectors(j.position, snap.position);
        if (frames++ > 20) expect(off.distanceTo(last)).toBeLessThan(0.1);
        last.copy(off);
        expect(Math.hypot(off.x, off.z)).toBeLessThan(1.9);
        expect(Math.abs(off.y)).toBeLessThan(0.95);
      }
    });
    expect(jake.ridden).toBe(true);
  }
}, 30000);
