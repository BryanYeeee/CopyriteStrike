import * as T from 'three';
import { addTerrain } from '../../physics/TerrainColliders';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { EAST } from './grid';
import { valleyMaterial } from './valleyMaterial';

export const HALF_WIDTH = 8;
export const CREST = EAST + 72;
export const TOP = 18;
export const CENTER_Z = 100;

export function elevation(x: number) {
  return TOP * T.MathUtils.smoothstep(x, EAST, CREST);
}

function strip(positions: number[], uv: number[], columns: number) {
  const faces: number[] = [];
  for (let i = columns; i < positions.length / 3; i++) {
    if (i % columns === 0) continue;
    const a = i - columns - 1;
    faces.push(a, a + 1, i - 1, i - 1, a + 1, i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(faces), 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function summitPath(group: T.Group, physics: PhysicsWorld) {
  const floor: number[] = [],
    uv: number[] = [];
  // Use the same vertices for the visible road and the physics surface.
  for (let x = EAST; x <= CREST + 1; x++) {
    const t = (x - EAST) / (CREST - EAST);
    const bend = Math.sin(t * 2 * Math.PI) * Math.sin(t * Math.PI) * 1.9;
    const y = elevation(x) - 0.018 * T.MathUtils.smoothstep(x, CREST - 2, CREST);
    for (const side of [-1, 1]) {
      floor.push(x, y, CENTER_Z + side * HALF_WIDTH);
      uv.push(x, side * HALF_WIDTH - bend);
    }
  }
  const road = strip(floor, uv, 2);
  const remove = addTerrain(
    physics,
    road.attributes.position.array as Float32Array,
    road.index!.array as Uint32Array,
  );
  const soil = valleyMaterial(false);
  const rock = valleyMaterial(true);
  const meshes = [new T.Mesh(road, soil)];
  // The last stretch opens from the valley walls onto a narrow ridge.
  // Fold the flanks below the fog, with a higher lip near the pass.
  for (const side of [-1, 1]) {
    const points: number[] = [],
      coord: number[] = [];
    for (let x = EAST - 14; x <= CREST + 3; x++) {
      const fade = T.MathUtils.smoothstep(x, EAST - 14, EAST);
      const crest = 1 - T.MathUtils.smoothstep(x, CREST - 10, CREST + 3);
      const u = x + side * 127;
      const peak =
        fade *
        crest *
        (1.35 +
          5 * (1 - T.MathUtils.smoothstep(x, EAST, EAST + 22)) +
          0.72 * Math.sin(u * 0.42) +
          0.4 * Math.sin(u * 1.5));
      for (let j = -12; j <= 12; j++) {
        const t = (12 + j * side) / 24;
        const jag = 0.5 * Math.sin(u * 1.8 + t * 11) + 0.42 * Math.cos(u * 0.58 - t * 19);
        const width = HALF_WIDTH - 1.55 + t * 10 + t * t * 17 + 0.42 * Math.sin(u * 0.33) + 0.2 * jag;
        const ridge = peak * T.MathUtils.smoothstep(t, 0, 0.19) + fade * Math.min(1, t * 6) * jag;
        const y =
          elevation(x) -
          0.18 +
          Math.max(0.4 * fade * T.MathUtils.smoothstep(t, 0, 0.07), ridge) -
          31 * t * t * t;
        points.push(x, y, CENTER_Z + side * width);
        coord.push(u, t * 38);
      }
    }
    meshes.push(new T.Mesh(strip(points, coord, 25), rock));
  }
  group.add(...meshes);
  return {
    update(night: boolean, feet: T.Vector3) {
      rock.uniforms.night.value = soil.uniforms.night.value = night;
      soil.uniforms.feet.value.copy(feet);
    },
    dispose() {
      remove();
      for (const mesh of meshes) mesh.geometry.dispose();
      soil.dispose();
      rock.dispose();
    },
  };
}
