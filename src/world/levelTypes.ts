// A level is plain data. Each solid is declared once and yields a mesh and a collider.

export type Vec3 = readonly [number, number, number];

/** Meshes are merged per batch. */
export type Batch = 'ground' | 'sidewalk' | 'buildings' | 'lab' | 'props';

export interface Solid {
  batch: Batch;
  center: Vec3;
  size: Vec3;
  /** Euler XYZ in degrees. */
  rotation?: Vec3;
  color: number;
  /** Invisible solids (boundary walls) have a collider only. */
  invisible?: boolean;
}

/** A flat painted rectangle with no collider (asphalt, road markings). */
export interface Decal {
  x: readonly [number, number];
  z: readonly [number, number];
  color: number;
  /** Higher layers draw on top. */
  layer: 1 | 2;
}

export interface BackdropBox {
  center: Vec3;
  size: Vec3;
}

export interface LevelData {
  solids: Solid[];
  decals: Decal[];
  lampPosts: { x: number; z: number }[];
  /** Lamp post collider and mesh size. */
  lampPost: { width: number; height: number };
  anchors: Vec3[];
  backdrop: BackdropBox[];
  spawn: { position: Vec3; yawDeg: number };
  circlingDummy?: { position: Vec3; yawDeg: number; circleRadius: number };
  trainingDummy?: { position: Vec3; yawDeg: number };
  /** A big, heavy target for practising air combos. */
  bigDummy?: { position: Vec3; yawDeg: number; scale: number; weight: number };
}
