// The sunset avenue (docs/visual-direction.md §8). Data only.
import { PALETTE } from '../../render/atmosphere';
import { block, mulberry32, tierAnchors, tierSolid, type Tier } from '../levelKit';
import type { BackdropBox, Decal, LevelData, Solid, Vec3 } from '../levelTypes';
import { movementLab } from './movementLab';

interface Tower {
  x: readonly [number, number];
  z: readonly [number, number];
  tiers: Tier[];
}

const TOWERS: Tower[] = [
  // N1, with a spire.
  { x: [-95, -61], z: [-55, -25], tiers: [{ y: [0, 55], inset: 0 }, { y: [55, 85], inset: 4 }] },
  // N2, with a rooftop tank.
  { x: [-45, -5], z: [-53, -25], tiers: [{ y: [0, 60], inset: 0 }] },
  // N3, the landmark.
  {
    x: [60, 90],
    z: [-51, -25],
    tiers: [{ y: [0, 70], inset: 0 }, { y: [70, 95], inset: 3 }, { y: [95, 110], inset: 6 }],
  },
  { x: [-60, -24], z: [25, 57], tiers: [{ y: [0, 70], inset: 0 }] },
  // S2: low enough that its roof is reachable.
  { x: [58, 86], z: [25, 53], tiers: [{ y: [0, 48], inset: 0 }] },
];

const HALF = 180;
const WALL_HEIGHT = 300;
const SIDEWALK_HEIGHT = 0.15;
/** The avenue furniture stops here; the movement lab starts. */
const LAB_EDGE = 108;
const CROSS_STREET = [20, 40] as const;

function buildings(): { solids: Solid[]; anchors: Vec3[] } {
  const solids: Solid[] = [];
  const anchors: Vec3[] = [];
  TOWERS.forEach((tower, i) => {
    const color = PALETTE.facades[i % PALETTE.facades.length]!;
    for (const tier of tower.tiers) {
      solids.push(tierSolid(tower.x, tower.z, tier, color));
      anchors.push(...tierAnchors(tower.x, tower.z, tier));
    }
  });

  // N1 spire.
  solids.push(block('buildings', PALETTE.gunmetal, [-79, -77], [85, 100], [-41, -39]));
  anchors.push([-78, 100.3, -40]);
  // N2 rooftop tank.
  solids.push(block('buildings', PALETTE.concrete, [-29, -21], [60, 66], [-43, -35]));
  for (const x of [-29.3, -20.7]) for (const z of [-43.3, -34.7]) anchors.push([x, 66.3, z]);
  return { solids, anchors };
}

function road(): Decal[] {
  const decals: Decal[] = [
    { x: [-HALF, LAB_EDGE], z: [-12, 12], color: PALETTE.asphalt, layer: 1 },
    { x: CROSS_STREET, z: [-HALF, -12], color: PALETTE.asphalt, layer: 1 },
    { x: CROSS_STREET, z: [12, HALF], color: PALETTE.asphalt, layer: 1 },
  ];
  const paint = (x: readonly [number, number], z: readonly [number, number], color: number) =>
    decals.push({ x, z, color, layer: 2 });

  for (const [from, to] of [[-HALF, 14], [46, LAB_EDGE]] as const) {
    for (const z of [-0.3, 0.3]) paint([from, to], [z - 0.08, z + 0.08], PALETTE.markingAmber);
    for (let x = from; x + 3 <= to; x += 8) {
      for (const z of [-6, 6]) paint([x, x + 3], [z - 0.08, z + 0.08], PALETTE.markingWhite);
    }
  }
  // Crosswalks on both sides of the junction.
  for (const x of [15, 42]) {
    for (let z = -11; z <= 9; z += 2) paint([x, x + 3], [z, z + 1], PALETTE.markingWhite);
  }
  return decals;
}

function sidewalks(): Solid[] {
  const solids: Solid[] = [];
  for (const x of [[-HALF, CROSS_STREET[0]], [CROSS_STREET[1], LAB_EDGE]] as const) {
    for (const z of [[-17, -12], [12, 17]] as const) {
      solids.push(block('sidewalk', PALETTE.sidewalk, x, [0, SIDEWALK_HEIGHT], z));
    }
  }
  return solids;
}

function boundary(): Solid[] {
  const wall = (x: readonly [number, number], z: readonly [number, number]): Solid => ({
    ...block('props', 0, x, [0, WALL_HEIGHT], z),
    invisible: true,
  });
  return [
    wall([-HALF - 1, -HALF], [-HALF, HALF]),
    wall([HALF, HALF + 1], [-HALF, HALF]),
    wall([-HALF, HALF], [-HALF - 1, -HALF]),
    wall([-HALF, HALF], [HALF, HALF + 1]),
  ];
}

function barriers(): Solid[] {
  return [[-30, -9], [-72, 9], [62, 9], [8, -9]].map(([x, z]) =>
    block('props', PALETTE.concrete, [x! - 1.25, x! + 1.25], [0, 1], [z! - 0.3, z! + 0.3]),
  );
}

function lampPosts(): { x: number; z: number }[] {
  const posts: { x: number; z: number }[] = [];
  for (let x = -175; x <= 105; x += 25) {
    if (x >= CROSS_STREET[0] && x <= CROSS_STREET[1]) continue;
    posts.push({ x, z: -13 }, { x, z: 13 });
  }
  return posts;
}

/** A ring of silhouettes 350–700 m out. No collision, no shadows. */
function backdrop(): BackdropBox[] {
  const random = mulberry32(7);
  return Array.from({ length: 50 }, (_, i) => {
    const angle = ((i + random() * 0.8) / 50) * Math.PI * 2;
    const radius = 350 + random() * 350;
    const height = 40 + random() * 180;
    return {
      center: [Math.cos(angle) * radius, height / 2, Math.sin(angle) * radius],
      size: [20 + random() * 30, height, 20 + random() * 30],
    };
  });
}

export function urbanSandbox(): LevelData {
  const towers = buildings();
  const lab = movementLab();
  return {
    solids: [
      block('ground', PALETTE.ground, [-HALF, HALF], [-1, 0], [-HALF, HALF]),
      ...sidewalks(),
      ...towers.solids,
      ...lab.solids,
      ...barriers(),
      ...boundary(),
    ],
    decals: [...road(), ...lab.decals],
    lampPosts: lampPosts(),
    lampPost: { width: 0.25, height: 6 },
    anchors: towers.anchors,
    backdrop: backdrop(),
    spawn: { position: [100, 0, 0], yawDeg: 90 },
    circlingDummy: { position: [89, 0, -6], yawDeg: -90, circleRadius: 3 },
    trainingDummy: { position: [86, 0, 0], yawDeg: -90 }, // 14 m ahead, facing the spawn
    bigDummy: { position: [90, 0, 7], yawDeg: -90, scale: 2.2, weight: 180 },
  };
}
