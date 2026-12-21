import type { Scene, Vector3 } from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { valleyFog } from './valleyFog';
import { landscape } from './landscape';
import { landmarks } from './landmarks';
import { Visits } from './visits';
import { createStream } from './stream';
import { StreamingStats } from '../../debug/StreamingStats';
import { GATE, RIDGE, Travel } from './travel';

/** World lifecycle only. Game owns the current fighter, input, camera and HUD. */
export function createApproach(
  scene: Scene,
  physics: PhysicsWorld,
  anchors: AnchorRegistry,
  load?: Parameters<typeof createStream>[0],
) {
  const fog = valleyFog();
  const stats = new StreamingStats();
  const travel = new Travel(createStream(load ?? stats.load), physics, anchors);
  const updateLandscape = landscape(scene, travel.material, physics);
  const updateCity = landmarks(scene, travel.material, physics);
  const active = travel.canEnter.bind(travel);
  const visits = new Visits();
  let elapsed = 0;
  let ready = false;
  travel.requestTravel(RIDGE);
  return {
    travel,
    stats,
    render: fog.render,
    get ready() {
      return ready;
    },
    respawn() {
      travel.requestTravel(RIDGE);
    },
    jump(position: Vector3) {
      travel.requestTravel(position.x > 0 ? RIDGE : GATE);
    },
    update(position: Vector3, dt: number, night = true) {
      const arrival = travel.update(position);
      if (arrival) ready = true;
      if (ready) {
        elapsed += dt;
        updateLandscape(night, arrival ?? position);
        const { x, y, z } = arrival ?? position;
        const gateDistance = Math.hypot(x - 496, z - 100);
        fog.update(elapsed, night, gateDistance);
        // Proximity frees E and both mouse buttons for fighter abilities.
        const lit = visits.visit(x, z, Math.abs(y) < 5);
        updateCity(gateDistance, active(GATE), lit, elapsed);
      }
      return arrival;
    },
  };
}
