import * as T from 'three';
import { Batch } from './geometry';
import { bank, clamp, EAST, floorHeight, floorStrip, road, STEP, WEST } from './grid';
import { Layer } from '../../physics/collisionGroups';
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

export function landscape(scene: T.Scene, material: T.Material, physics: PhysicsWorld) {
  const cliff = valleyMaterial(true);
  for (const side of [-1, 1, 0]) wallSurface(scene, physics, cliff, side);
  // The fortress closes the east end. No floor or playable space behind it.
  const minZ = bank(EAST, -1),
    maxZ = bank(EAST, 1);
  addTerrain(
    physics,
    new Float32Array([EAST, -30, minZ, EAST, 600, minZ, EAST, -30, maxZ, EAST, 600, maxZ]),
    new Uint32Array([0, 2, 1, 2, 3, 1]),
  );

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
  const bridge = new Batch();
  bridge.box(300, -3.87, 100, 42, 0.2, 10, 0x408497);
  bridge.box(300, -0.49, 100, 60, 1.08, 4.4, 0xac9f8b);
  const rot = new T.Quaternion();
  for (const z of [98, 102]) {
    bridge.box(300, 0.4, z, 60, 1, 0.55, 0xa0937c);
    bridge.box(300, 0.95, z, 60, 0.16, 0.7, 0xeee0bc);
    physics.addBox(new T.Vector3(300, 0.47, z), new T.Vector3(60, 1.15, 0.6), rot, Layer.WORLD);
    for (let x = 270; x <= 330; x += 10) {
      bridge.box(x, -1.6, z, 0.7, 6, 0.7, 0xaaa18e);
      bridge.box(x, 1.44, z, 0.86, 0.2, 0.86, 0xe7d6b1);
    }
  }
  scene.add(new T.Mesh(bridge.finish(), material));
  return (night: boolean, position: T.Vector3) => {
    soil.uniforms.feet.value.copy(position);
    cliff.uniforms.night.value = soil.uniforms.night.value = night;
  };
}
