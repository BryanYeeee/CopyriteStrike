import RAPIER from '@dimforge/rapier3d-compat';
import type { Mesh } from 'three';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { registerCommonSections } from '../../../config/sections';
import { TuningStore } from '../../../config/TuningStore';
import { SIM_DT } from '../../../core/constants';
import { createSim, testLevel } from '../../../movement/testHarness';
import { installArena, SPAWN } from '../../../world/colosseum/layout';
import { mulberry32 } from '../../../world/levelKit';
import { RattlesnakeJake } from './RattlesnakeJake';
import { RattlesnakeJakeView } from './RattlesnakeJakeView';

beforeAll(async () => { await RAPIER.init(); });

it('charges with its neck up: its open jaw clears the sand, and its fangs still find whoever stands there', () => {
  const at = new Vector3();
  let rushes = 0, bites = 0, widest = 0;
  for (const seed of [2, 8]) {
    const level = testLevel([], SPAWN);
    level.solids = [];
    const sim = createSim({ level });
    installArena(sim.physics, sim.anchors);
    sim.place(20, 0, 60);
    const tuning = registerCommonSections(new TuningStore(), { debugUrl: false }).jake;
    tuning.fireEvery = 999;
    const jake = new RattlesnakeJake(sim.combat, sim.events, sim.physics, tuning, mulberry32(seed));
    sim.events.on('combat:hit', ({ ability }) => { bites += Number(ability === 'jake.bite'); });
    sim.events.on('jake:moment', ({ kind }) => { rushes += Number(kind === 'rush'); });
    jake.spawn(sim.fighter);
    const view = new RattlesnakeJakeView(), jaw = view.root.getObjectByName('jaw') as Mesh;
    const corners = jaw.geometry.attributes.position!;
    let lowest = Infinity, frame = 0;
    sim.run(40, () => {
      jake.tick(SIM_DT, sim.fighter, false, (d) => sim.motor.carry(d));
      view.update(jake, 1, SIM_DT, false);
      if (jake.phase !== 'rush') return;
      widest = Math.max(widest, jaw.rotation.x);
      if (frame++ % 4) return;
      view.root.updateMatrixWorld(true);
      for (let i = 0; i < corners.count; i += 7) lowest = Math.min(lowest, at.fromBufferAttribute(corners, i).applyMatrix4(jaw.matrixWorld).y);
    });
    expect(lowest).toBeGreaterThan(0);
  }
  expect(widest).toBeGreaterThan(0.7);
  expect(rushes).toBeGreaterThan(2);
  expect(bites / rushes).toBeGreaterThanOrEqual(0.5);
}, 30000);
