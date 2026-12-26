import { Quaternion, Vector3 } from 'three';
import { Layer } from '../../physics/collisionGroups';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import type { Vec3 } from '../levelTypes';

// The master sandbox has 360 x 360 metres of playable ground. The inscribed
// polygon of this ellipse has the same area, before counting either vault.
export const BAYS = 48;
export const ARC = (2 * Math.PI) / BAYS;
export const RX = 224;
export const RZ = 360 ** 2 / ((RX * Math.sin(ARC) * BAYS) / 2);
export const GATE = RZ * Math.cos(ARC / 2);
export const TUNNEL = 38;
export const WIDTH = 13;
export const SPAWN: Vec3 = [0, 0, GATE + 19];
export const TOWER = { x: 72, z: 5, r: 11 };
// Leave a clear run down the middle. The moving target circles west of its spawn.
export const ARENA_TARGETS = {
  trainingDummy: { position: [-3, 0, GATE - 10], yawDeg: 180 },
  circlingDummy: { position: [-9, 0, GATE - 18], yawDeg: 180, circleRadius: 3 },
  bigDummy: { position: [9, 0, GATE - 16], yawDeg: 180, scale: 2.2, weight: 180 },
  ally: { position: [4, 0, GATE - 8], yawDeg: 180 },
} as const;
export const OPPONENTS: Vec3[] = [
  [0, 0, -GATE - 21],
  [-7, 0, -GATE - 16],
  [7, 0, -GATE - 16],
];

export function bay(i: number, offset = 0) {
  const a = i * ARC,
    c = Math.cos(a),
    s = Math.sin(a);
  const rx = RX + offset,
    rz = RZ + offset;
  return {
    x: rx * s * Math.cos(ARC / 2),
    z: rz * c * Math.cos(ARC / 2),
    yaw: Math.atan2(rz * s, rx * c),
    length: 2 * Math.hypot(rx * c, rz * s) * Math.sin(ARC / 2),
    gate: i === 0 || i === BAYS / 2,
  };
}

export const columns = [
  { count: 6, rx: 53, rz: 49, heights: [36, 55, 28, 49, 32, 46] },
  { count: 12, rx: 111, rz: 100, heights: [56, 33, 48, 62, 39, 29] },
  { count: 18, rx: 172, rz: 149, heights: [31, 46, 60, 34, 54, 41] },
].flatMap(({ count, rx, rz, heights }) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * (i + 0.5)) / count;
    const height = heights[i % heights.length];
    return { x: rx * Math.sin(angle), z: rz * Math.cos(angle), height, r: 1.85 + height * 0.025 };
  }),
);

export function installArena(physics: PhysicsWorld, anchors: AnchorRegistry) {
  const up = new Vector3(0, 1, 0);
  function box(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    physics.addBox(
      new Vector3(x, y, z),
      new Vector3(w, h, d),
      new Quaternion().setFromAxisAngle(up, yaw),
      Layer.WORLD,
    );
  }
  box(0, -1, 0, 2 * RX + 4, 2, 2 * (GATE + TUNNEL) + 4);
  for (let i = 0; i < BAYS; i++) {
    const { x, z, yaw, length, gate } = bay(i);
    if (gate) continue;
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    box(x + dx, 150, z + dz, length + 0.5, 300, 2, yaw);
    for (const height of [15, 38, 65]) anchors.add(x - 0.6 * dx, height, z - 0.6 * dz);
  }
  for (const side of [-1, 1]) {
    const z = side * (GATE + TUNNEL / 2);
    for (const end of [-1, 1]) {
      box(end * (WIDTH + 1), 150, z, 2, 300, TUNNEL + 1);
      anchors.add(end * WIDTH, 10, side * (GATE - 1.7));
    }
    box(0, 15, side * (GATE + TUNNEL), 2 * WIDTH + 2, 30, 2);
    // Chords along the inside of the barrel vault let a web swing clear the arch.
    for (let j = 0; j < 12; j++) {
      const a = ((j + 0.5) * Math.PI) / 12;
      physics.addBox(
        new Vector3(13.5 * Math.cos(a), 9 + 13.5 * Math.sin(a), z),
        new Vector3(1.4, 3.65, TUNNEL + 1),
        new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), a),
        Layer.WORLD,
      );
    }
    box(0, 161, side * GATE, 2 * WIDTH + 2, 278, 2);
  }
  for (const { x, z, r, height: h } of columns) {
    physics.addCylinder(new Vector3(x, h / 2, z), h, r, Layer.WORLD);
    for (const y of [1.05, h - 1.05]) box(x, y, z, r * 2.8, 2.1, r * 2.8);
    for (const sign of [-1, 1]) {
      const span = r * 1.4 + 0.42;
      anchors.add(x + span * sign, h + 0.25, z);
      anchors.add(x, h + 0.25, z + span * sign);
      if (h > 38) {
        anchors.add(x + sign * (r + 0.32), h * 0.59, z);
        anchors.add(x, h * 0.59, z + sign * (r + 0.32));
      }
    }
  }
  physics.refreshQueries();
}
