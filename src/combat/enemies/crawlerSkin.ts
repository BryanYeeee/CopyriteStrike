import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial, Uint16BufferAttribute, Vector3 } from 'three';
import { JOINTS, type JointName } from '../../presentation/pose';
import { ProceduralRig, type RigSkin } from '../../presentation/ProceduralRig';

const hide = 0x20252d;
const ridge = 0x424b56;
const shadow = 0x10121b;
const maw = 0x080509;
const flesh = 0x792e38;
const horn = 0x918479;

type Ring = [y: number, x: number, z: number, width: number, depth: number, color: number];
let shared: ReturnType<RigSkin> | undefined;

// All crawlers have the same bind pose. Upload one indexed surface for the whole pack.
const crawlerSkin: RigSkin = bones => {
  if (shared) return shared;
  const positions: number[] = [];
  const colors: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const indices: number[] = [];
  const origin = new Vector3();
  const color = new Color();

  // Join square cross sections, keeping triangular teeth and talons. Zero-width tips use one vertex, no hidden end plates.
  function loft(joint: JointName, sides: 3 | 4, rings: Ring[], inner = 0): void {
    bones[joint].getWorldPosition(origin);
    const index = JOINTS.indexOf(joint);
    let previous = -1;
    let count = 0;
    for (const [y, x, z, width, depth, tint] of rings) {
      const start = positions.length / 3;
      const n = width ? sides : 1;
      for (let i = 0; i < n; i++) {
        const angle = i * Math.PI * 2 / n;
        const u = sides === 4 ? (i === 0 || i === 3 ? 1 : -1) : Math.cos(angle);
        const v = sides === 4 ? (i < 2 ? 1 : -1) : Math.sin(angle);
        positions.push(origin.x + x + u * width, origin.y + y, origin.z + z + v * depth);
        color.setHex(inner && n > 1 && inner * u < -0.4 ? flesh : tint);
        color.multiplyScalar(1 + 0.45 * Math.sin(13 * i + start));
        colors.push(color.r, color.g, color.b);
        joints.push(index, 0, 0, 0);
        weights.push(1, 0, 0, 0);
      }
      if (previous >= 0) {
        for (let i = 0; i < sides; i++) {
          const a = previous + i % count;
          const b = previous + (i + 1) % count;
          const c = start + i % n;
          const d = start + (i + 1) % n;
          if (a !== b) indices.push(a, b, c);
          if (c !== d) indices.push(b, d, c);
        }
      }
      previous = start;
      count = n;
    }
  }

  loft('hips', 4, [
    [0.13, 0, 0, 0, 0, hide], [0.016, 0, 0.02, 0.184, 0.13, hide],
    [-0.07, 0, 0, 0.146, 0.112, hide], [-0.136, 0, 0, 0, 0, shadow],
  ]);
  loft('spine', 4, [
    [0.26, 0, 0, 0.16, 0.12, hide], [0.09, 0, 0.01, 0.102, 0.093, shadow],
    [-0.026, 0, 0, 0.135, 0.11, hide], [-0.11, 0, 0, 0, 0, shadow],
  ]);
  loft('chest', 4, [
    [0.33, 0, 0.08, 0, 0, ridge], [0.244, 0, 0.044, 0.27, 0.157, hide],
    [0.166, 0, -0.016, 0.262, 0.174, ridge], [0.097, 0, -0.01, 0.222, 0.163, hide],
    [-0.05, 0, 0, 0.122, 0.1, shadow],
  ]);
  loft('neck', 4, [
    [0.17, 0, -0.061, 0.09, 0.08, hide], [0, 0, 0, 0.123, 0.131, shadow],
    [-0.14, 0, 0, 0, 0, hide],
  ]);

  // A deep, eyeless cleft framed by two curled mandibles and a swept central crest.
  loft('head', 4, [
    [0.32, 0, -0.125, 0, 0, ridge], [0.204, 0, -0.108, 0.087, 0.092, hide],
    [0.13, 0, -0.093, 0.139, 0.137, maw], [0.043, 0, -0.115, 0.108, 0.109, maw],
    [-0.043, 0, -0.069, 0, 0, hide],
  ]);
  loft('head', 4, [
    [0.065, 0, -0.237, 0, 0, flesh], [0.022, 0, -0.174, 0.131, 0.096, ridge],
    [-0.036, 0, -0.13, 0.085, 0.062, hide], [-0.065, 0, -0.075, 0, 0, shadow],
  ]);

  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    loft('head', 4, [
      [0.258, s * 0.127, -0.204, 0, 0, horn],
      [0.177, s * 0.151, -0.141, 0.046, 0.075, ridge],
      [0.108, s * 0.149, -0.125, 0.065, 0.114, hide],
      [0.047, s * 0.106, -0.171, 0.054, 0.083, ridge],
      [0, s * 0.06, -0.138, 0, 0, shadow],
    ], s);
    for (let i = 0; i < 3; i++) {
      const y = 0.077 + i * 0.035;
      loft('head', 3, [
        [y + 0.023, s * 0.137, -0.218, 0.018, 0.019, 0x985f5b],
        [y, s * (0.065 + i * 0.01), -0.245, 0, 0, horn],
      ]);
    }
    loft(`upperArm${side}`, 4, [
      [0.093, -s * 0.04, 0.02, 0, 0, ridge], [-0.012, 0, 0, 0.093, 0.105, hide],
      [-0.19, s * 0.023, 0.01, 0.064, 0.074, ridge], [-0.445, 0, 0, 0.042, 0.05, shadow],
      [-0.498, 0, 0, 0, 0, hide],
    ]);
    loft(`foreArm${side}`, 4, [
      [0.047, 0, 0, 0, 0, hide], [-0.018, 0, 0, 0.064, 0.069, ridge],
      [-0.188, s * 0.029, 0, 0.062, 0.065, hide], [-0.455, 0, 0, 0.037, 0.044, ridge],
      [-0.523, 0, 0, 0, 0, hide],
    ]);
    loft(`hand${side}`, 4, [
      [0.068, 0, 0, 0, 0, shadow], [0, 0, 0, 0.049, 0.048, ridge], [-0.073, 0, 0, 0.081, 0.043, hide],
      [-0.119, 0, 0, 0, 0, ridge],
    ]);
    for (let i = -1; i <= 1; i++) {
      const length = i === 0 ? 0.304 : 0.256;
      loft(`hand${side}`, 3, [
        [-0.061, i * 0.041, 0, 0.025, 0.023, hide],
        [-0.152, i * 0.083, -0.012, 0.021, 0.021, ridge],
        [-length + 0.042, i * 0.089, -0.044, 0.014, 0.017, hide],
        [-length, i * 0.061, -0.106, 0, 0, horn],
      ]);
    }
    loft(`thigh${side}`, 4, [
      [0.141, 0, 0, 0, 0, shadow], [-0.05, 0, 0, 0.098, 0.115, hide],
      [-0.231, s * 0.019, -0.01, 0.077, 0.096, ridge], [-0.45, 0, 0, 0.063, 0.075, hide],
      [-0.5, 0, 0, 0, 0, shadow],
    ]);
    loft(`shin${side}`, 4, [
      [0.049, 0, 0, 0, 0, hide], [-0.018, 0, -0.009, 0.072, 0.075, ridge],
      [-0.165, 0, 0.039, 0.069, 0.079, hide], [-0.45, 0, 0, 0.052, 0.057, shadow],
    ]);
    loft(`foot${side}`, 4, [
      [0.112, 0, 0, 0, 0, hide], [-0.01, 0, -0.077, 0.078, 0.177, ridge],
      [-0.045, 0, -0.092, 0.074, 0.168, shadow], [-0.048, 0, -0.08, 0, 0, shadow],
    ]);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.48 });
  shared = { geometry, material };
  return shared;
};

export function createCrawlerRig(): ProceduralRig {
  return new ProceduralRig(crawlerSkin, 0xffffff, {
    foreArmL: ['upperArmL', 0, -0.46, 0], handL: ['foreArmL', 0, -0.46, 0],
    foreArmR: ['upperArmR', 0, -0.46, 0], handR: ['foreArmR', 0, -0.46, 0],
  });
}
