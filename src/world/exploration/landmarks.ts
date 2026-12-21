import * as T from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { Layer } from '../../physics/collisionGroups';
import { Batch } from './geometry';

type Level = 'skyline' | 'terraces' | 'gate';
export function cityLevel(current: Level, distance: number, ready: boolean): Level {
  if (ready && distance < (current === 'gate' ? 210 : 180)) return 'gate';
  if (distance < (current === 'skyline' ? 600 : 630)) return 'terraces';
  return 'skyline';
}

const ivory = 0xfff4d8,
  stone = 0xe2dacc,
  slate = 0x38546b,
  gold = 0xdca45c;
const center = 738;
const radius = 218;
const sides = 32;

function tower(b: Batch, x: number, y: number, z: number, r: number, h: number) {
  b.add(new T.CylinderGeometry(r * 0.9, r, h, 8), ivory, x, y + h / 2, z);
  b.add(new T.CylinderGeometry(r * 1.08, r * 1.08, h * 0.1, 8), stone, x, y + h * 0.92, z);
  b.add(new T.ConeGeometry(r * 1.1, r * 2.5, 8), slate, x, y + h + r * 1.25, z);
  b.add(new T.OctahedronGeometry(r * 0.18), gold, x, y + h + r * 2.5, z);
}

function fortress() {
  const b = new Batch();
  for (let level = 0; level < 7; level++) {
    const r = radius - level * 27;
    const h = (level + 1) * 26;
    b.add(new T.CylinderGeometry(r, r + 2, 32, sides), stone, center, h - 16, 100);
    b.add(new T.CylinderGeometry(r + 1.8, r + 2, 3, sides), ivory, center, h - 1.5, 100);
    for (let i = -6; i <= 6; i++) {
      const a = (i * Math.PI) / 12;
      const x = center - r * Math.cos(a),
        z = 100 + r * Math.sin(a);
      tower(b, x, h - 29, z, level === 0 ? 6 : 4.2, 36 + (i % 3 === 0 ? 9 : 0));
    }
  }
  for (const side of [-1, 1]) tower(b, 720, 178, 100 + side * 28, 8, 38);
  tower(b, 737, 180, 100, 15, 80);
  tower(b, 705, 179, 100, 9, 55);
  // Preserve the gate silhouette from the bridge while the close details stream in.
  b.box(510, 12, 100, 19, 25, 30, stone);
  b.box(500.3, 6, 100, 0.7, 13, 11, 0x37272a);
  b.add(new T.CylinderGeometry(5.5, 5.5, 0.7, 32).rotateZ(Math.PI / 2), 0x37272a, 500.3, 12, 100);
  for (const z of [87, 113]) tower(b, 502, 0, z, 5.8, 35);
  return b.finish();
}

function terraces() {
  const b = new Batch();
  for (let j = 0; j < 7; j++) {
    const r = radius - j * 27,
      h = 26 * (j + 1);
    for (let i = -22; i <= 22; i++) {
      const a = (i * Math.PI) / 44;
      const x = center - (r - 12) * Math.cos(a),
        z = 100 + (r - 12) * Math.sin(a);
      const tall = 6 + Math.abs(9 * Math.sin(i * 523 + j));
      b.box(x, h + tall / 2, z, 10, tall, 8, ivory, a);
      b.add(new T.ConeGeometry(7.8, 5, 4).rotateY(a + Math.PI / 4), slate, x, h + tall + 2.5, z);
      b.box(center - (r + 0.3) * Math.cos(a), h - 10, 100 + (r + 0.3) * Math.sin(a), 1.5, 5, 1.4, slate, a);
    }
  }
  return b.finish();
}

function gatehouse() {
  const b = new Batch();
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI * (i + 0.5)) / 16;
    b.add(
      new T.BoxGeometry(1.2, 1.45, 1.35).rotateX(angle - Math.PI / 2),
      ivory,
      499.5,
      12 + 6 * Math.sin(angle),
      100 - 6 * Math.cos(angle),
    );
  }
  for (let i = -5; i <= 5; i++) {
    const height = 12 + Math.sqrt(30 - i * i);
    b.box(499.88, height / 2, 100 + i, 0.16, height, 0.9, 0x5c3726);
  }
  for (const side of [-1, 1]) {
    const z = 100 + side * 13;
    for (const x of [460, 475, 490]) {
      const verge = 100 + side * 6;
      b.add(new T.CylinderGeometry(0.06, 0.1, 6.5, 6), slate, x, 3.25, verge);
      b.add(new T.OctahedronGeometry(0.21).scale(1, 2.1, 1), gold, x, 6.65, verge);
      b.box(x, 6.12, verge, 0.12, 0.12, 2.15, gold);
      b.box(x, 4.55, verge, 0.07, 3.1, 1.56, slate);
      b.box(x, 3.15, verge, 0.09, 0.095, 1.56, gold);
      b.add(new T.OctahedronGeometry(0.4).scale(0.12, 2.1, 1), gold, x - 0.09, 4.6, verge);
      b.box(x, 0.39, verge, 0.92, 0.78, 0.92, stone);
      b.box(x, 0.8, verge, 1, 0.16, 1, ivory);
    }
    b.box(499.6, 6, 100 + side * 6.2, 1.4, 12, 1.44, ivory);
    for (const y of [1, 5, 10, 14]) b.box(499.71, y, 100 + side * 2.78, 0.25, 0.3, 5.4, gold);
    b.box(499.65, 8.7, 100 + side * 0.3, 0.32, 17.4, 0.26, gold);
    b.box(496.5, 20, z, 0.3, 13, 3.6, slate);
    b.box(496.3, 26, z, 0.4, 0.32, 4.8, gold);
    b.add(new T.OctahedronGeometry(1.1).scale(0.2, 2.4, 1), gold, 496.2, 20, z);
    for (let y = 0; y < 31; y += 4)
      b.add(new T.CylinderGeometry(5.9 - y * 0.015, 5.9 - y * 0.015, 0.25, 8), stone, 502, y, z);
  }
  for (let i = -4; i <= 4; i++) b.box(501, 26, 100 + i * 2.5, 2, 2.3, 1.4, ivory);
  b.box(501, 24.5, 100, 3, 1.5, 24, ivory);
  b.add(new T.OctahedronGeometry(1.9).scale(0.4, 1.2, 1), gold, 500.3, 21, 100);
  b.add(new T.CylinderGeometry(0.6, 0.85, 1.25, 8), slate, 496, 0.625, 100);
  b.add(new T.CylinderGeometry(1, 0.5, 0.4, 8), gold, 496, 1.4, 100);
  b.add(new T.CylinderGeometry(0.86, 0.86, 0.1, 8), 0x33221e, 496, 1.63, 100);
  return b.finish();
}

export function landmarks(scene: T.Scene, material: T.Material, physics: PhysicsWorld) {
  const skyline = new T.Mesh(fortress(), material);
  scene.add(skyline);
  let level: Level = 'skyline';
  let middle: T.Mesh | undefined, gate: T.Mesh | undefined;
  const flame = new T.Mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: 0xffb338 }));
  scene.add(flame);
  const remove: (() => void)[] = [];
  const removeGate: (() => void)[] = [];
  function solid(x: number, z: number, w: number, d: number, a = 0, bag = removeGate) {
    const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a);
    // Only the front wall of the city intersects the playable valley.
    const height = bag === remove ? 100 : 32;
    bag.push(
      physics.addRemovableBox(
        new T.Vector3(x, height / 2 - 3, z),
        new T.Vector3(w, height, d),
        q,
        Layer.WORLD,
      ),
    );
  }

  return function updateCity(distance: number, ready: boolean, lit: boolean, time: number) {
    const next = cityLevel(level, distance, ready);
    if (next !== level) {
      if (next !== 'skyline' && !middle) {
        middle = new T.Mesh(terraces(), material);
        scene.add(middle);
        for (let i = -2; i < 2; i++) {
          const a = ((i + 0.5) * Math.PI * 2) / sides;
          solid(center - radius * Math.cos(a), 100 + radius * Math.sin(a), 6, 45, a, remove);
        }
      }
      if (next === 'skyline' && middle) {
        middle.removeFromParent();
        middle.geometry.dispose();
        middle = undefined;
        for (const release of remove.splice(0)) release();
      }
      if (next === 'gate') {
        gate = new T.Mesh(gatehouse(), material);
        scene.add(gate);
        solid(510, 100, 21, 32);
        for (const z of [87, 113]) solid(502, z, 11, 11);
        for (const x of [460, 475, 490])
          for (const z of [94, 106]) {
            removeGate.push(
              physics.addRemovableBox(
                new T.Vector3(x, 3.25, z),
                new T.Vector3(0.55, 6.5, 0.55),
                new T.Quaternion(),
                Layer.WORLD,
              ),
            );
          }
        removeGate.push(
          physics.addRemovableBox(
            new T.Vector3(496, 0.8, 100),
            new T.Vector3(1.5, 1.6, 1.5),
            new T.Quaternion(),
            Layer.WORLD,
          ),
        );
      } else if (gate) {
        gate.removeFromParent();
        gate.geometry.dispose();
        gate = undefined;
        for (const release of removeGate.splice(0)) release();
      }
      physics.refreshQueries();
      level = next;
    }
    // Cull while the nearest banners are still behind opaque fog. Keep collision
    // and detail loading independent of visibility, including on return trips.
    const visible = distance < 150;
    skyline.visible = visible;
    if (middle) middle.visible = visible;
    if (gate) gate.visible = visible;
    flame.visible = visible && lit && !!gate;
    flame.position.set(496, 2.6, 100);
    flame.scale.set(0.79, 1.5 + 0.32 * Math.sin(time * 13), 0.79);
    flame.rotation.y = time * 3;
  };
}
