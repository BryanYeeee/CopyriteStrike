// Blue J's own body (§14), traced from the user's picture: one upright gumdrop with his head
// overlapping it, five petal eyes, slim limbs, ice spikes and an ink outline. Cut in chunky flat facets
// with squared-off sides, never smooth and round. Render only.
import {
  BackSide, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, DoubleSide, Group, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, SplineCurve, Vector2, Vector3,
} from 'three';
import { MODEL_HEIGHT, ProceduralRig, type SkeletonOverride } from '../../../presentation/ProceduralRig';
import { JOINTS, type JointName } from '../../../presentation/pose';
import { BLUE_J_BODY } from '../duo/formation';
import { baked, free, fuse, gather, ink } from './bake';

export const COBALT = 0x1d74ce, AZURE = 0x58a9ea;
export const LINE = 0x0b2348;
const INK = 0x0a0d18, CREAM = 0xfff6cd, ICE = 0xdff4fd;
/** The lengths of his limbs (model size). */
export const ARM = { upper: 0.36, fore: 0.32 };
export const LEG = { upper: 0.28, fore: 0.24 };
/** His head: nearly a ball, about its joint. */
const HEAD = new Vector3(0.45, 0.44, 0.45);
/** How thick the outline is. */
const EDGE = 0.011;
/** On his hands, which swell the most. */
const FINE = 0.006;
const UP = new Vector3(0, 1, 0);

const paint = (color: number, roughness = 0.55): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: 0.12, flatShading: true });

/** How square he is: 2 is round, more is boxier. */
const SQUARE = 3;
/** How far out his boxy surface is that way, against a ball's. */
const boxy = (x: number, y: number, z: number): number =>
  Math.hypot(x, y, z) / ((Math.abs(x) ** SQUARE + Math.abs(y) ** SQUARE + Math.abs(z) ** SQUARE) ** (1 / SQUARE) || 1);
/** Under 1, a point (from his head's joint) is inside his head. */
export const headDepth = ({ x, y, z }: Vector3): number =>
  ((Math.abs(x) / HEAD.x) ** SQUARE + (Math.abs(y) / HEAD.y) ** SQUARE + (Math.abs(z) / HEAD.z) ** SQUARE) ** (1 / SQUARE);

/** Squares a round shape off; `flat`: only its cross-section. */
function square(geometry: BufferGeometry, flat = false): BufferGeometry {
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), out = boxy(x, flat ? 0 : y, z);
    at.setXYZ(i, x * out, flat ? y : y * out, z * out);
  }
  return geometry;
}

/** A mesh with a thin dark line round it. */
function inked(geometry: BufferGeometry, material: MeshStandardMaterial, edge = EDGE): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  const shell = geometry.clone(), at = shell.getAttribute('position'), out = shell.getAttribute('normal');
  for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) + edge * out.getX(i), at.getY(i) + edge * out.getY(i), at.getZ(i) + edge * out.getZ(i));
  mesh.add(new Mesh(shell, new MeshBasicMaterial({ color: LINE, side: BackSide })));
  return mesh;
}

const ball = (x: number, y: number, z: number): BufferGeometry => square(new SphereGeometry(1, 8, 6)).scale(x, y, z);

/** Lies on his head: `long` round it from his muzzle, `turn` from straight up, narrow then full then round (rad). */
function petal(turn: number, start: number, long: number, wide: number, shift: number, lift: number): BufferGeometry {
  const ROWS = 14, COLS = 6, at: number[] = [], index: number[] = [];
  const s = Math.sin(turn), c = Math.cos(turn);
  for (let r = 0; r <= ROWS; r++) {
    const t = r / ROWS, half = wide * Math.max(0, Math.sin(Math.PI * t ** 1.5)) ** 0.6;
    for (let k = 0; k <= COLS; k++) {
      const along = start + long * t, across = shift * Math.sin(Math.PI * Math.min(1, t) * 0.5) + half * (2 * k / COLS - 1);
      const x = along * s + across * c, y = along * c - across * s, far = Math.hypot(x, y), spread = Math.sin(far) / (far || 1);
      const u = x * spread, v = y * spread, w = -Math.cos(far), out = boxy(u, v, w);
      at.push((HEAD.x + lift) * u * out, (HEAD.y + lift) * v * out, (HEAD.z + lift) * w * out);
      if (r < ROWS && k < COLS) {
        const a = r * (COLS + 1) + k, b = a + COLS + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** An icicle: his blue at the root, white at the tip. */
function spike(wide: number, tall: number, x: number, y: number, z: number, way: Vector3): Mesh {
  const geometry = new ConeGeometry(wide, tall, 5, 5).translate(0, tall / 2, 0);
  const at = geometry.getAttribute('position'), colors = new Float32Array(at.count * 3), root = new Color(AZURE), tip = new Color(ICE), mix = new Color();
  for (let i = 0; i < at.count; i++) mix.lerpColors(root, tip, Math.min(1, 1.5 * at.getY(i) / tall)).toArray(colors, i * 3);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const mesh = inked(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: AZURE, emissiveIntensity: 0.4, flatShading: true }));
  mesh.position.set(x, y, z);
  mesh.quaternion.setFromUnitVectors(UP, way.normalize());
  return mesh;
}

function put(mesh: Mesh, x: number, y: number, z: number): Mesh {
  mesh.position.set(x, y, z);
  return mesh;
}

function head(): Group {
  const group = new Group(), black = paint(INK, 0.35);
  const cream = new MeshStandardMaterial({ color: CREAM, roughness: 0.5, emissive: CREAM, emissiveIntensity: 0.3, side: DoubleSide });
  const rim = new MeshBasicMaterial({ color: INK, side: DoubleSide });
  group.add(inked(square(new SphereGeometry(1, 14, 10)).scale(HEAD.x, HEAD.y, HEAD.z), paint(COBALT)));
  for (let i = -2; i <= 2; i++) {
    const turn = i * 0.64, long = i ? 0.93 : 1.02;
    // Brushed on: the black is thick down one side only.
    group.add(new Mesh(petal(turn, 0.13, long + 0.1, 0.215, -0.065, 0.012), rim), new Mesh(petal(turn, 0.15, long, 0.172, 0, 0.024), cream));
  }
  group.add(put(inked(ball(0.085, 0.065, 0.08), paint(COBALT)), 0, -0.075, -0.42));
  for (const s of [-1, 1]) {
    group.add(put(inked(ball(0.052, 0.07, 0.05), paint(COBALT)), s * 0.044, -0.128, -0.44));
    // A little folded ear.
    const ear = put(inked(ball(0.02, 0.075, 0.05), paint(COBALT)), s * 0.435, -0.03, 0.03);
    ear.rotation.z = s * 0.15;
    group.add(ear);
  }
  group.add(put(new Mesh(ball(0.058, 0.038, 0.04), black), 0, -0.066, -0.492));
  group.add(put(new Mesh(ball(0.034, 0.036, 0.03), black), 0, -0.215, -0.435), put(new Mesh(ball(0.02, 0.02, 0.02), paint(0xd0343c)), 0, -0.22, -0.452));
  group.add(spike(0.085, 0.44, 0, 0.35, 0.31, new Vector3(0, 0.85, 0.6)), spike(0.052, 0.26, 0.05, 0.05, 0.42, new Vector3(0.1, 0.22, 1)));
  return group;
}

function trunk(): Group {
  const group = new Group();
  const side = [[0, -0.65], [0.17, -0.63], [0.3, -0.54], [0.375, -0.36], [0.405, -0.12], [0.41, 0.12], [0.405, 0.34], [0.37, 0.52]] as const;
  const outline = new SplineCurve(side.map(([x, y]) => new Vector2(x, y))).getPoints(9);
  outline[0]!.x = 0;
  group.add(put(inked(square(new LatheGeometry(outline, 14), true), paint(COBALT)), 0, 0, 0.03));
  group.add(spike(0.052, 0.25, -0.05, 0.06, 0.42, new Vector3(-0.08, 0.15, 1)), spike(0.05, 0.24, 0.04, -0.33, 0.38, new Vector3(0.06, -0.05, 1)));
  return group;
}

/** Hangs down from its joint, a little thinner at the end. */
const limb = (long: number, wide: number): Mesh => inked(new CapsuleGeometry(wide, long, 2, 6).translate(0, -long / 2, 0), paint(COBALT));

/** A mitt with stubby fingers, hardly wider than his arm. */
const SLIM = 0.78;
export function hand(): Group {
  const group = new Group();
  group.add(put(inked(ball(0.075, 0.08, 0.07), paint(COBALT), FINE), 0, -0.05, 0));
  for (let i = 0; i < 4; i++) {
    const thumb = i === 3;
    group.add(put(inked(ball(0.027, 0.052, 0.034), paint(COBALT), FINE), thumb ? 0 : (i - 1) * 0.046, thumb ? -0.06 : -0.115, thumb ? -0.07 : -0.018));
  }
  for (const piece of group.children) {
    piece.position.multiplyScalar(SLIM);
    piece.scale.setScalar(SLIM);
  }
  return group;
}

function foot(): Group {
  const group = new Group();
  group.add(put(inked(ball(0.06, 0.04, 0.115), paint(COBALT)), 0, -0.01, -0.05));
  return group;
}

/** Moves with `joint` alone. */
function carry(part: BufferGeometry, joint: JointName): void {
  const { count } = part.getAttribute('position'), index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    index[i * 4] = JOINTS.indexOf(joint);
    weight[i * 4] = 1;
  }
  part.setAttribute('skinIndex', new BufferAttribute(index, 4));
  part.setAttribute('skinWeight', new BufferAttribute(weight, 4));
}

/** His skeleton in one skin and one outline, which `free` frees along with it. */
export function makeBlueJ(): { rig: ProceduralRig; free: () => void } {
  const layout: SkeletonOverride = {
    hips: [null, 0, 0.2, 0], chest: ['spine', 0, 0.43, 0], neck: ['chest', 0, 0.35, 0], head: ['neck', 0, 0.18, -0.03],
  };
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    layout[`upperArm${side}`] = ['chest', s * 0.385, 0.13, -0.05];
    layout[`foreArm${side}`] = [`upperArm${side}`, 0, -ARM.upper, 0];
    layout[`hand${side}`] = [`foreArm${side}`, 0, -ARM.fore, 0];
    layout[`thigh${side}`] = ['hips', s * 0.17, -0.01, 0];
    layout[`shin${side}`] = [`thigh${side}`, 0, -LEG.upper, 0];
    layout[`foot${side}`] = [`shin${side}`, 0, -LEG.fore, 0];
  }
  const pieces: [JointName, Group][] = [];
  const hang = (joint: JointName, piece: Group): void => { pieces.push([joint, piece]); };
  hang('head', head());
  hang('chest', trunk());
  for (const side of ['L', 'R'] as const) {
    hang(`upperArm${side}`, new Group().add(limb(ARM.upper, 0.052)));
    hang(`foreArm${side}`, new Group().add(limb(ARM.fore, 0.045)));
    hang(`hand${side}`, hand());
    hang(`thigh${side}`, new Group().add(limb(LEG.upper, 0.062)));
    hang(`shin${side}`, new Group().add(limb(LEG.fore, 0.049)));
    hang(`foot${side}`, foot());
  }
  const solid: BufferGeometry[] = [], lines: BufferGeometry[] = [];
  const owned = { geometry: new BufferGeometry(), material: baked(), outline: { geometry: new BufferGeometry(), material: ink() } };
  const rig = new ProceduralRig((bones) => {
    for (const [joint, piece] of pieces) {
      bones[joint].getWorldPosition(piece.position);
      const from = [solid.length, lines.length] as const;
      gather(piece, solid, lines);
      for (const part of [...solid.slice(from[0]), ...lines.slice(from[1])]) carry(part, joint);
      free(piece);
    }
    owned.geometry = fuse(solid);
    owned.outline.geometry = fuse(lines);
    return owned;
  }, 0, layout);
  rig.root.scale.setScalar(BLUE_J_BODY.standingHeight / MODEL_HEIGHT);
  return {
    rig,
    free() {
      rig.dispose();
      for (const { geometry, material } of [owned, owned.outline]) {
        geometry.dispose();
        material.dispose();
      }
    },
  };
}
