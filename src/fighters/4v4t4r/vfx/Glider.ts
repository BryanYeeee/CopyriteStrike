import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3,
} from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';

type Point = [number, number, number];
const GRIP = 0.74;
const TIP = new Vector3(1.99, 0.035, 0.35);
const WOOD = 0x60391f;
const RIB = 0x884927;
const left = new Vector3();
const right = new Vector3();

/** Both sails, spars and the split tail share one vertex-coloured mesh. Forward is -Z. */
function gliderGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const tint = new Color();
  function triangle(color: number, a: Point, b: Point, c: Point): void {
    positions.push(...a, ...b, ...c);
    tint.setHex(color);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }

  // Square spars, with the narrow ribs raised just above the fabric.
  function spar(a: Point, b: Point, width: number, color = WOOD): void {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const x = (b[2] - a[2]) * width / length;
    const z = (a[0] - b[0]) * width / length;
    const corner = (p: Point, i: number): Point => {
      const side = i < 2 ? 1 : -1;
      return [p[0] + x * side, p[1] + (i === 0 || i === 3 ? width : -width), p[2] + z * side];
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      triangle(color, corner(a, i), corner(b, i), corner(a, j));
      triangle(color, corner(b, i), corner(b, j), corner(a, j));
    }
    for (const p of [a, b]) {
      triangle(color, corner(p, 0), corner(p, 1), corner(p, 2));
      triangle(color, corner(p, 0), corner(p, 2), corner(p, 3));
    }
  }

  const hub: Point = [0, 0.2, -0.45];
  const tail: Point = [0, 0.035, 1.91];
  spar([0, 0.23, -0.86], tail, 0.034);
  spar([0, 0.235, -0.93], [0, 0.23, -0.85], 0.037, 0xdda157);
  spar([0, 0.206, -0.51], [0, 0.194, -0.39], 0.052, 0xb17137);
  for (const s of [-1, 1]) {
    const grip: Point = [s * GRIP, 0, 0];
    const edge: Point[] = [
      [s * TIP.x, TIP.y, TIP.z], [s * 1.78, -0.025, 0.79],
      [s * 1.36, -0.055, 1.13], [s * 0.79, -0.04, 1.34], [0, 0.067, 1.42],
    ];
    spar(hub, grip, 0.023);
    spar(grip, edge[0], 0.024);
    spar([s * 0.66, 0.022, -0.05], [s * 0.79, 0, 0.014], 0.029, 0xcf904d);
    // Leave an open triangle over the grips. The taut panels fan out from the spine.
    const root: Point = [0, 0.135, 0.26];
    for (let i = 0; i < edge.length - 1; i++) {
      triangle(i % 2 ? 0xd83819 : 0xef5123, root, edge[i], edge[i + 1]);
      spar(root, edge[i], 0.012, RIB);
      spar(edge[i], edge[i + 1], 0.009, 0x9e2d18);
    }
    spar(hub, edge[1], 0.016);
    spar(hub, edge[2], 0.015);
    const fin: Point = [s * 0.63, 0.04, 1.94];
    triangle(0xe84a1b, [0, 0.079, 1.45], fin, tail);
    spar([0, 0.079, 1.45], fin, 0.013);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class Glider {
  readonly mesh = new Mesh(gliderGeometry(), new MeshStandardMaterial({
    vertexColors: true, side: DoubleSide, roughness: 0.84,
  }));

  update(rig: ProceduralRig, open: boolean, pitch = 0): void {
    this.mesh.visible = open;
    if (!open) return;
    this.mesh.rotation.x = pitch;
    rig.root.worldToLocal(rig.socket('handL', left));
    rig.root.worldToLocal(rig.socket('handR', right));
    this.mesh.position.lerpVectors(left, right, 0.5);
    // The grip span opens with the arms during the pose blend.
    this.mesh.scale.x = Math.max(0.1, (right.x - left.x) / (2 * GRIP));
  }

  wingtip(sign: number, out: Vector3): void {
    out.copy(TIP);
    out.x *= sign * this.mesh.scale.x;
    out.applyQuaternion(this.mesh.quaternion).add(this.mesh.position);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
