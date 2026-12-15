import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerCommonSections } from '../config/sections';
import { TuningStore } from '../config/TuningStore';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { box, testLevel } from '../movement/testHarness';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { addLevelColliders } from '../world/levelColliders';
import type { Solid } from '../world/levelTypes';
import { computeAim, createAim } from './aim';
import { CombatWorld } from './CombatWorld';
import type { Combatant } from './types';

beforeAll(async () => {
  await RAPIER.init();
});

const CAMERA = new Vector3(0, 2, 6);
const CHEST = new Vector3(0, 1.5, 0);
const FORWARD = new Vector3(0, 0, -1);

function aimAt(solids: Solid[], targetZ?: number) {
  const events = new EventBus<GameEvents>();
  const store = new TuningStore({ events });
  const { combat: tuning } = registerCommonSections(store, { debugUrl: false });
  const physics = new PhysicsWorld();
  addLevelColliders(testLevel(solids), physics);
  physics.step();
  const combat = new CombatWorld(tuning, events);
  if (targetZ !== undefined) {
    combat.add({
      id: 'dummy', position: new Vector3(0, 1, targetZ), radius: 0.4, height: 1.9,
    } as Combatant);
  }
  return computeAim(CAMERA, FORWARD, CHEST, 100, 'me', physics, combat, createAim());
}

describe('aim', () => {
  it('ignores geometry between the camera and the player', () => {
    const behind = box([0, 2, 3], [4, 4, 0.5]);
    const ahead = box([0, 2, -20], [4, 4, 1]);
    const aim = aimAt([behind, ahead]);
    expect(aim.origin.z).toBeCloseTo(0);
    expect(aim.point.z).toBeCloseTo(-19.5);
    expect(aim.target).toBeNull();
  });

  it('picks a combatant in front of the level, and not one behind it', () => {
    expect(aimAt([], -10).target?.id).toBe('dummy');
    expect(aimAt([box([0, 2, -5], [4, 4, 1])], -10).target).toBeNull();
  });

  it('points to the end of its range on a miss', () => {
    const aim = aimAt([]);
    expect(aim.point.z).toBeCloseTo(-100);
    expect(aim.distance).toBe(100);
  });
});
