import * as T from 'three';
import { bank, clamp, EAST, floorHeight, floorStrip, road, STEP, WEST } from './grid';
import { addTerrain } from '../../physics/TerrainColliders';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { valleyMaterial } from './valleyMaterial';

// A single strip per face. Keep the gameplay boundary vertical even under overhangs.
function wallSurface(scene: T.Scene, physics: PhysicsWorld, material: T.Material, side: number) {
  const end = side === 0;
  const columns = end ? 12 : (EAST - WEST) / STEP;
  const rows = 72;
  const positions = [],
    faces = [],
    plane = [],
    collision = [],
    uv = [];
  for (let i = 0; i <= columns; i++) {
    const x = end ? WEST : WEST + i * STEP;
    const z = end ? T.MathUtils.lerp(bank(x, -1), bank(x, 1), i / columns) : bank(x, side);
    const y = floorHeight(x, z);
    const u = end ? z : x + side * 230;
    plane.push(x, -30, z, x, 600, z);
    if (i < columns) {
      const k = 2 * i;
      if (side === 1 || end) collision.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      else collision.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
    }
    const summit =
      202 +
      45 * Math.sin(u * 0.028) +
      26 * Math.cos(u * 0.079) +
      12 * Math.sin(u * 0.22) +
      4 * Math.cos(u * 0.77);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const h = t * (summit + 4) - 4;
      const q = u + 4 * Math.sin(h * 0.042 + u * 0.025) + 0.85 * Math.sin(h * 0.25 + u * 0.13);
      const ledges =
        9 * Math.sin(q * 0.076) +
        4 * Math.cos(q * 0.23) +
        1.7 * Math.sin(q * 0.47 + h * 0.093) +
        0.8 * Math.cos(q * 1.3 - h * 0.32) +
        0.6 * Math.sin(u * 12.17 + h * 7.81);
      const retreat = clamp((h - 15) / 45) * (Math.max(0, ledges + 8) + 72 * t * t);
      // Join the back wall exactly to the two banks at the foot of the valley.
      const xx = end ? x - retreat * Math.sin((Math.PI * i) / columns) : x;
      const zz = end ? z : z + side * retreat * clamp((x - WEST) / 20);
      positions.push(xx, y + h, zz);
      uv.push(u, y + h);
      if (i === columns || j === rows) continue;
      const a = i * (rows + 1) + j;
      const b = a + rows + 1;
      if (side === 1 || end) faces.push(a, a + 1, b, b, a + 1, b + 1);
      else faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  scene.add(new T.Mesh(g, material));
  addTerrain(physics, new Float32Array(plane), new Uint32Array(collision));
}

export function landscape(scene: T.Scene, physics: PhysicsWorld) {
  const cliff = valleyMaterial(true);
  for (const side of [-1, 1, 0]) wallSurface(scene, physics, cliff, side);
  // Continuous floor above the streamed collision strips, including distant bends.
  const { positions: points, indices } = floorStrip(WEST, EAST);
  const uv = [];
  for (let i = 0; i < points.length; i += 3) uv.push(points[i], points[i + 2] - road(points[i]));
  const ground = new T.BufferGeometry();
  ground.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  ground.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  ground.setIndex(indices);
  ground.computeVertexNormals();
  const soil = valleyMaterial(false);
  scene.add(new T.Mesh(ground, soil));
  return (night: boolean, position: T.Vector3) => {
    soil.uniforms.feet.value.copy(position);
    cliff.uniforms.night.value = soil.uniforms.night.value = night;
  };
}
