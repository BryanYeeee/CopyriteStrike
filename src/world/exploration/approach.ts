/** @deprecated Legacy v2 exploration world, retained for reference and regression tests. */
import type { Scene, Vector3 } from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { valleyFog } from './valleyFog';
import { landscape } from './landscape';
import type { Destination } from './destination';
// import { minasTirith as destination } from './landmarks';
import { weathertop as destination } from './weathertop';
import { createStream } from './stream';
import { StreamingStats } from '../../debug/StreamingStats';
import { GATE, RIDGE, Travel } from './travel';

/** World lifecycle only. Game owns the current fighter, input, camera and HUD. */
export function createApproach(
  scene: Scene,
  physics: PhysicsWorld,
  anchors: AnchorRegistry,
  load?: Parameters<typeof createStream>[0],
  end: Destination = destination,
) {
  const fog = valleyFog(end.height, end.cloudRim);
  const stats = new StreamingStats();
  const travel = new Travel(createStream(load ?? stats.load), physics, anchors, end.contains);
  const updateLandscape = landscape(scene, physics);
  const updateDestination = end.mount(scene, travel.material, physics, anchors);
  const active = travel.canEnter.bind(travel);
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
        const { x, z } = arrival ?? position;
        const gateDistance = x >= 500 ? 0 : Math.hypot(x - 496, z - 100);
        fog.update(elapsed, night, gateDistance, x);
        updateDestination(gateDistance, active(GATE), elapsed, night, arrival ?? position);
      }
      return arrival;
    },
  };
}
