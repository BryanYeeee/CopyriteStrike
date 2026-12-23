import { Group, PointLight, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { CombatWorld } from '../combat/CombatWorld';
import { combatSection } from '../combat/tuning';
import { TuningStore } from '../config/TuningStore';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { LightBlade } from '../fighters/jchrist/ascend/LightBlade';
import { MAX_SPILL, NightLights, nightSource } from './NightLights';

function setup() {
  const scene = new Scene();
  const events = new EventBus<GameEvents>();
  const combat = new CombatWorld(new TuningStore().register(combatSection), events);
  const lights = new NightLights(scene, events);
  const begin = (night = true) => lights.begin(night, new Vector3(), 1 / 60, combat);
  const frame = (night = true) => {
    begin(night);
    lights.finish();
    return lights.uniforms.spillCount.value;
  };
  return { scene, lights, events, begin, frame };
}

it('tracks the world-space blade, its charge and stowing, without lighting the wooden cross', () => {
  const { scene, frame, lights } = setup();
  const blade = new LightBlade();
  scene.add(blade.root);
  blade.update(0, 1, 0);
  expect(frame()).toBe(0);
  blade.root.position.set(4, 2, 1);
  blade.root.rotation.z = Math.PI / 2;
  blade.update(1, 5, 0);
  expect(frame()).toBe(1);
  const u = lights.uniforms;
  expect(u.spillStart.value[0].x).toBe(4);
  expect(u.spillAxis.value[0].x).toBeCloseTo(-5);
  const power = u.spillColor.value[0].x;
  blade.update(1, 5, 0, 1);
  frame();
  expect(u.spillColor.value[0].x).toBeGreaterThan(power);
  blade.root.visible = false;
  expect(frame()).toBe(0);
  blade.dispose();
});

it('limits simultaneous sources, favours nearby light and clears the map and actors in daylight', () => {
  const { scene, lights, begin, frame } = setup();
  begin();
  for (let i = 20; i >= 0; i--) lights.add(new Vector3(i, 1, 0), 0xff0000, 8, 9);
  lights.finish();
  expect(lights.uniforms.spillCount.value).toBe(MAX_SPILL);
  expect(lights.uniforms.spillStart.value.map(p => p.x)).toEqual([0, 1, 2, 3, 4, 5]);
  const points = scene.children.filter(o => o instanceof PointLight);
  expect(points.some(p => p.intensity > 0)).toBe(true);
  expect(frame(false)).toBe(0);
  expect(points.every(p => p.intensity === 0)).toBe(true);
});

it('drops detached effects and lets a meteor flash expire', () => {
  const { scene, frame, events } = setup();
  const effect = new Group();
  nightSource(effect, 0xff0000, 20, 8);
  scene.add(effect);
  expect(frame()).toBe(1);
  effect.removeFromParent();
  expect(frame()).toBe(0);
  events.emit('combat:explosion', { x: 1, y: 0, z: 3, radius: 8, lightColor: 0xffce93 });
  expect(frame()).toBe(1);
  for (let i = 0; i < 21; i++) frame();
  expect(frame()).toBe(0);
});
