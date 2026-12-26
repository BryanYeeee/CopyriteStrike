import type { Material, Scene, Vector3 } from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';

/** The last valley tile stays loaded while its adjoining destination is in use. */
export interface Destination {
  contains: (x: number, z: number) => boolean;
  cloudRim?: { center: Vector3; radius: number; pathHalfWidth: number };
  height?: (x: number, z: number) => number;
  mount(
    scene: Scene,
    material: Material,
    physics: PhysicsWorld,
    anchors: AnchorRegistry,
  ): (distance: number, ready: boolean, time: number, night: boolean, position: Vector3) => void;
}
