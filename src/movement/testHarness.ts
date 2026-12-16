// Headless sim: the real motor, level colliders and Spidass tuning, driven by scripted input.
// Test-only. Call `await RAPIER.init()` before creating one.
import { Vector3 } from 'three';
import { CombatWorld } from '../combat/CombatWorld';
import { Projectiles } from '../combat/Projectiles';
import { registerCommonSections } from '../config/sections';
import { TuningStore } from '../config/TuningStore';
import { SIM_DT } from '../core/constants';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { DebugDraw } from '../debug/DebugDraw';
import { Fighter } from '../fighters/createFighter';
import { spidass } from '../fighters/spidass/definition';
import type { FighterDefinition } from '../fighters/types';
import type { ActionId } from '../input/actions';
import { DEFAULT_BINDINGS } from '../input/bindings';
import { InputState } from '../input/InputState';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { AnchorRegistry } from '../world/AnchorRegistry';
import { addLevelColliders } from '../world/levelColliders';
import type { LevelData, Solid, Vec3 } from '../world/levelTypes';

/** A flat floor plus the given solids. */
export function testLevel(solids: Solid[] = [], spawn: Vec3 = [0, 0, 0]): LevelData {
  const floor: Solid = {
    batch: 'ground', center: [0, -1, 0], size: [2000, 2, 2000], color: 0x808080,
  };
  return {
    solids: [floor, ...solids], decals: [], lampPosts: [], lampPost: { width: 0.2, height: 5 },
    anchors: [], backdrop: [], spawn: { position: spawn, yawDeg: 0 },
  };
}

/** An axis-aligned test solid. */
export function box(center: Vec3, size: Vec3, rotation?: Vec3): Solid {
  return { batch: 'buildings', center, size, rotation, color: 0x808080 };
}

export interface SimOptions {
  level?: LevelData;
  def?: FighterDefinition;
}

const CAMERA_DISTANCE = 5.5;

export function createSim({ level = testLevel(), def = spidass }: SimOptions = {}) {
  const events = new EventBus<GameEvents>();
  const store = new TuningStore({ events });
  const common = registerCommonSections(store, { debugUrl: false });
  const physics = new PhysicsWorld();
  const anchors = new AnchorRegistry();
  addLevelColliders(level, physics);
  for (const [x, y, z] of level.anchors) anchors.add(x, y, z);
  const combat = new CombatWorld(common.combat, events);
  const projectiles = new Projectiles(physics, combat, events);

  const fighter = new Fighter(
    def,
    {
      store, physics, anchors, events, input: common.input,
      combat, combatTuning: common.combat, projectiles, vfx: common.vfx,
      debug: { on: () => false } as unknown as DebugDraw,
    },
    { position: new Vector3(...level.spawn.position), yaw: (level.spawn.yawDeg * Math.PI) / 180 },
    { id: 'player', teamId: 'player' },
  );
  combat.add(fighter);

  const input = new InputState(DEFAULT_BINDINGS);
  const keys = new Set<ActionId>();
  const look = { yaw: (level.spawn.yawDeg * Math.PI) / 180, pitch: 0 };
  const code = (action: ActionId) => DEFAULT_BINDINGS[action][0]!;

  // Where the follow camera would sit: behind the chest, along the look direction.
  const eye = new Vector3();
  const camera = () => {
    const flat = Math.cos(look.pitch) * CAMERA_DISTANCE;
    return eye.copy(fighter.motor.position).add(new Vector3(
      Math.sin(look.yaw) * flat,
      def.body.tetherOrigin - Math.sin(look.pitch) * CAMERA_DISTANCE,
      Math.cos(look.yaw) * flat,
    ));
  };

  const sim = {
    input,
    combat,
    combatTuning: common.combat,
    projectiles,
    fighter,
    motor: fighter.motor,
    events,
    store,
    physics,
    anchors,
    look,
    hold(...actions: ActionId[]) {
      for (const action of actions) {
        if (keys.has(action)) continue;
        keys.add(action);
        input.press(code(action));
      }
    },
    release(...actions: ActionId[]) {
      for (const action of actions) {
        keys.delete(action);
        input.release(code(action));
      }
    },
    releaseAll() {
      sim.release(...keys);
    },
    /** Runs `seconds` of simulation, calling `each` after every tick. */
    run(seconds: number, each?: () => void) {
      for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
        physics.flushEdits();
        combat.tickEffects(SIM_DT);
        fighter.fixedUpdate(input.sample(look.yaw, look.pitch, SIM_DT, camera()), SIM_DT);
        projectiles.tick(SIM_DT);
        each?.();
      }
    },
    step() {
      sim.run(SIM_DT);
    },
    /** Puts the fighter at rest on the ground and lets it settle. */
    place(x: number, y: number, z: number) {
      fighter.motor.teleport(new Vector3(x, y, z));
      sim.run(0.2);
    },
    speed: () => Math.hypot(fighter.motor.velocity.x, fighter.motor.velocity.z),
  };
  return sim;
}
