import * as T from 'three';
import type { AnchorRegistry } from '../AnchorRegistry';
import { addTerrain } from '../../physics/TerrainColliders';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { TileData } from './route';
import { bank, EAST, floorHeight, SIZE } from './grid';

export const terrainMaterial = () => new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export function mountTile(data: TileData, physics: PhysicsWorld, anchors?: AnchorRegistry) {
  const points = new Float32Array(data.positions);
  const indices = new Uint32Array(data.indices);
  const release = [addTerrain(physics, points, indices)];
  if (anchors) {
    const start = data.tile.x * SIZE;
    for (let x = start + 10; x < Math.min(start + SIZE, EAST - 20); x += 20) {
      for (const side of [-1, 1]) {
        const z = bank(x, side) - side * 0.15;
        const anchor = anchors.add(x, floorHeight(x, z) + 14, z);
        release.push(() => anchors.remove(anchor));
      }
    }
  }
  return {
    dispose() {
      for (const remove of release.splice(0)) remove();
    },
  };
}
