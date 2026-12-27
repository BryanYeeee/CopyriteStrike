import RAPIER from '@dimforge/rapier3d-compat';
import { InstancedMesh, Mesh, type Object3D } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: fourAvatar });
  const { fighter, motor, store, events } = sim;
  const presenter = fourAvatar.createPresenter({ def: fourAvatar, events, tuning: motor.baseTuning, store });
  const visuals = fighter.visuals;
  const roots = [presenter.root, ...visuals];
  function frame() {
    sim.run(SIM_DT);
    const snapshot = motor.interpolate(1);
    presenter.update(snapshot, SIM_DT);
    for (const ability of fighter.abilityModules) ability.present?.({ snapshot, presenter, alpha: 1 }, SIM_DT);
  }
  function dispose() {
    presenter.dispose();
    fighter.dispose();
  }
  return { sim, roots, visuals, frame, dispose };
}

function visibleInstances(roots: Object3D[]) {
  const meshes: InstancedMesh[] = [];
  for (const root of roots) root.traverseVisible(node => {
    if (node instanceof InstancedMesh) meshes.push(node);
  });
  return meshes;
}

it('keeps empty effects out of the render list and restores active slashes', () => {
  const { sim, roots, frame, dispose } = setup();
  frame();
  expect(visibleInstances(roots).filter(m => !m.count)).toHaveLength(0);
  sim.hold('ability.primary');
  frame();
  const primary = sim.fighter.abilityModules.find(a => a.id === '4v4t4r.primary')!.visual!;
  const [slash] = visibleInstances([primary]);
  expect(slash.count).toBeGreaterThan(0);
  expect(slash.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 * slash.count }]);
  sim.releaseAll();
  sim.run(3);
  frame();
  expect(visibleInstances([primary])).toHaveLength(0);
  const version = slash.instanceMatrix.version;
  frame();
  expect(slash.instanceMatrix.version).toBe(version);
  dispose();
});

it('releases the elemental meshes, geometry and materials when switching away', () => {
  const { visuals, frame, dispose } = setup();
  frame();
  const pending = new Set<object>();
  for (const root of visuals) root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const resource of [node.geometry, ...materials, ...(node instanceof InstancedMesh ? [node] : [])]) {
      pending.add(resource);
      resource.addEventListener('dispose', () => pending.delete(resource));
    }
  });
  expect(pending.size).toBeGreaterThan(0);
  dispose();
  expect([...pending].map(r => r.constructor.name)).toEqual([]);
});
