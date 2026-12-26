import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Layer } from '../../physics/collisionGroups';
import { addTerrain } from '../../physics/TerrainColliders';
import { mulberry32 } from '../levelKit';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import type { Destination } from './destination';
import { EAST } from './grid';
import { CENTER_Z, CREST, HALF_WIDTH, TOP, elevation, summitPath } from './summitPath';
import { ruinMaterial } from './ruinMaterial';
import { Batch, tint } from './geometry';

const radius = 42,
  deck = radius + 3,
  bays = 22,
  sector = (2 * Math.PI) / bays;
export const SUMMIT = new T.Vector3(CREST + radius + 2, TOP, CENTER_Z);
const { x: cx, z: cz } = SUMMIT;

const distance = (x: number, z: number) => Math.hypot(x - cx, z - cz);

function ruins(scene: T.Scene, physics: PhysicsWorld, anchors: AnchorRegistry) {
  const group = new T.Group();
  const random = mulberry32(629);
  const release: (() => void)[] = [];
  const poses: T.Matrix4[] = [],
    colors: T.Color[] = [];
  const transform = new T.Object3D();
  const material = ruinMaterial(SUMMIT, radius);
  const trim = new Batch();

  function solid(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    release.push(
      physics.addRemovableBox(
        new T.Vector3(x, y, z),
        new T.Vector3(w, h, d),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw),
        Layer.WORLD,
      ),
    );
  }
  function anchor(x: number, y: number, z: number) {
    const point = anchors.add(x, y, z);
    release.push(() => anchors.remove(point));
  }
  function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    pitch = 0,
    hex = 0x676767,
    tilt = 0,
  ) {
    transform.position.set(x, y, z);
    transform.rotation.set(pitch, yaw, tilt, 'YXZ');
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    poses.push(transform.matrix.clone());
    colors.push(new T.Color(hex).multiplyScalar(0.69 + random() * 0.53));
  }
  const path = summitPath(group, physics);
  for (const side of [-1, 1]) {
    // Keep the exposed edge of the ridge inside the movement boundary.
    for (let x = EAST + 1; x < CREST; x += 2) {
      solid(x, elevation(x) - 0.5, cz + side * HALF_WIDTH, 2.02, 3, 0.65);
    }
    solid(EAST + 0.45, 3, cz + side * (HALF_WIDTH + 6), 1, 8, 12);
  }
  // A flat, unbroken combat disk. A low parapet surrounds it except for the uphill path.
  const disk = new T.CylinderGeometry(deck, deck + 6, TOP + 8, 128);
  const court = new T.Mesh(tint(disk, 0x747474), material);
  court.position.set(cx, (TOP - 8) / 2, cz);
  group.add(court);
  const circle = [cx, TOP, cz],
    indices: number[] = [];
  for (let i = 0; i < 128; i++) {
    const a = (i * 2 * Math.PI) / 128;
    circle.push(cx + deck * Math.cos(a), TOP, cz + deck * Math.sin(a));
    indices.push(0, 1 + ((i + 1) % 128), i + 1);
  }
  release.push(addTerrain(physics, new Float32Array(circle), new Uint32Array(indices)));

  for (let i = 0; i < bays; i++) {
    const a = sector * (i + 0.5);
    const c = Math.cos(a),
      s = Math.sin(a);
    const x = cx + radius * c,
      z = cz + radius * s;
    const entry = i === bays / 2 || i === bays / 2 - 1;
    if (!entry) {
      solid(x, TOP + 0.65, z, 2.3, 1.3, 12.3, -a);
      for (let j = 0; j < 6; j++) {
        const t = (j + 0.5 - 3) * 2.0;
        const courses = 2 + Math.floor(random() * 2);
        for (let k = 0; k < courses; k++)
          block(x - t * s, TOP + 0.32 + 0.64 * k, z + t * c, 2.5, 0.66, 2.0, -a, (random() - 0.5) * 0.07);
      }
    }
    // Voussoirs are independent tapered-looking blocks. Leave some arches
    // standing and vary how far the broken pairs still reach toward the crown.
    const intact = [0, 3, 4, 7, 13, 16, 18, 21].includes(i);
    const start = TOP + 7.4;
    const count = 17;
    for (let k = 0; !entry && k < count; k++) {
      if (!intact && k >= i % 4 && k < count - ((i + 1) % 4)) continue;
      const angle = ((k + 0.5) * Math.PI) / count;
      const t = 4.88 * Math.cos(angle);
      block(
        x - t * s,
        start + 4.88 * Math.sin(angle),
        z + t * c,
        2.23,
        1.62,
        1.02,
        -a,
        Math.PI / 2 - angle,
        0x808080,
      );
    }
    if (intact) {
      solid(x, start + 4.88, z, 2.2, 1.4, 7.6, -a);
      anchor(x, start + 5.75, z);
    }
    if (i === bays / 2 - 1) continue; // Two open bays frame the path entrance.
    const turn = a + sector / 2;
    const px = cx + (radius + 0.42) * Math.cos(turn),
      pz = cz + (radius + 0.42) * Math.sin(turn);
    const layers = [19, 10, 13, 16, 20, 9, 12, 18, 8, 15, 0, 17, 9, 19, 11, 10, 17, 11, 15, 9, 13, 21][i];
    for (let k = 0; k < layers; k++) {
      const width = k === 0 || k === 6 ? 4.6 : 3.84;
      for (const sign of [-1, 1]) {
        const t = sign * width * 0.25;
        const chip = k === layers - 1 ? random() * 0.48 : 0;
        block(
          px - t * Math.sin(turn),
          TOP + k * 0.89 + 0.45 - chip / 2,
          pz + t * Math.cos(turn),
          3.6 + random() * 0.24,
          0.91 - chip,
          width / 2,
          -turn,
          (random() - 0.5) * 0.04,
          0x646464,
          chip * 0.33,
        );
      }
    }
    const h = layers * 0.89;
    solid(px, TOP + h / 2, pz, 3.72, h, 3.85, -turn);
    anchor(px, TOP + h + 0.26, pz);
    if (layers > 13) {
      for (let k = 0; k < 4; k++) {
        const inset = 1.4 + k * k * 0.18;
        block(
          px - inset * Math.cos(turn),
          TOP + h + 0.74 * k,
          pz - inset * Math.sin(turn),
          2.6,
          1.18,
          3.4,
          -turn,
          0,
          0x777777,
          -k * 0.22,
        );
      }
    }
  }

  roots(trim);
  outcrop(trim);
  const blocks = new T.InstancedMesh(
    tint(new RoundedBoxGeometry(1, 1, 1, 1, 0.045), 0xffffff),
    material,
    poses.length,
  );
  poses.forEach((pose, i) => {
    blocks.setMatrixAt(i, pose);
    blocks.setColorAt(i, colors[i]);
  });
  const detail = new T.Mesh(trim.finish(), material);
  group.add(blocks, detail);
  scene.add(group);
  physics.refreshQueries();
  return {
    update(night: boolean, position: T.Vector3) {
      path.update(night, position);
      material.uniforms.night.value = night;
      material.uniforms.feet.value.copy(position);
    },
    dispose() {
      group.removeFromParent();
      path.dispose();
      for (const remove of release) remove();
      blocks.dispose();
      blocks.geometry.dispose();
      disk.dispose();
      detail.geometry.dispose();
      material.dispose();
      physics.refreshQueries();
    },
  };
}

// Let exposed basalt fall away from the parapet into the mist. This is
// scenery beyond the collision boundary, kept in the same static mesh.
function outcrop(b: Batch) {
  const positions: number[] = [],
    indices: number[] = [];
  const segments = 192,
    rows = 12;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i < segments; i++) {
      const a = (i * 2 * Math.PI) / segments;
      const ridge = 2 * Math.sin(13 * a) + 1.3 * Math.cos(29 * a) + 0.8 * Math.sin(67 * a + t * 4);
      const r = deck - 1.3 + 38 * t + Math.min(1, t * 9) * ridge;
      const h = TOP - 0.26 - 49 * t ** 1.46 + Math.min(1, t * 7) * (0.68 * ridge + Math.cos(a * 6 + t * 12));
      const x = cx + r * Math.cos(a),
        z = cz + r * Math.sin(a);
      // Keep rock out of the path.
      const y = Math.min(TOP - 0.22, h, elevation(x) - 0.43 + Math.max(0, Math.abs(z - cz) - HALF_WIDTH));
      positions.push(x, y, z);
      if (j === rows) continue;
      const u = j * segments + i,
        v = j * segments + ((i + 1) % segments);
      indices.push(u, v, u + segments, v, v + segments, u + segments);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(g, 0x505050, 0, 0, 0);
}

// Gnarled roots hug the masonry, keeping the middle of the ring unobstructed.
function roots(b: Batch) {
  const random = mulberry32(372);
  for (const pier of [0, 4, 8, 12, 16, 20]) {
    const a = (pier + 1) * sector;
    const point = (h: number, t: number, r: number) =>
      new T.Vector3(cx + r * Math.cos(a) - t * Math.sin(a), TOP + h, cz + r * Math.sin(a) + t * Math.cos(a));
    for (let j = 0; j < 8; j++) {
      const sign = j % 2 ? 1 : -1;
      const h = 4 + random() * 7;
      const path = new T.CatmullRomCurve3([
        point(0.04, sign * (3 + random() * 3), radius - 5.0 + random() * 2),
        point(0.45, sign * 2, radius - 3.6),
        point(1.6, sign * 0.74, radius - 2.8),
        point(h * 0.5, sign * 1.24, radius - 2.35),
        point(h * 0.77, sign * 2.6, radius - 1.55),
        point(h, sign * (1.4 + random() * 2.75), radius - 1.32),
      ]);
      const tube = new T.TubeGeometry(path, 20, 0.3 + random() * 0.43, 7, false);
      const pos = tube.attributes.position,
        center = new T.Vector3(),
        v = new T.Vector3();
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        path.getPointAt(t, center);
        for (let k = 0; k < 8; k++) {
          const n = i * 8 + k;
          v.fromBufferAttribute(pos, n)
            .sub(center)
            .multiplyScalar(0.035 + Math.sin(t * Math.PI) * 0.79)
            .add(center);
          pos.setXYZ(n, v.x, v.y, v.z);
        }
      }
      tube.computeVertexNormals();
      b.add(tube, j % 2 ? 0x393630 : 0x514b44, 0, 0, 0);
    }
  }
}

export const weathertop: Destination = {
  contains(x, z) {
    return (x <= CREST + 2 && Math.abs(z - cz) <= HALF_WIDTH) || distance(x, z) < deck - 0.5;
  },
  height: elevation,
  cloudRim: { center: SUMMIT, radius, pathHalfWidth: HALF_WIDTH },
  mount(scene, _material, physics, anchors) {
    let arena: ReturnType<typeof ruins> | undefined;
    return (distance, ready, _time, night, position) => {
      if (!ready || distance > 210) {
        arena?.dispose();
        arena = undefined;
      } else if (!arena && distance < 180) arena = ruins(scene, physics, anchors);
      arena?.update(night, position);
    };
  },
};
