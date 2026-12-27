// J's rubber skin over a stretching limb: it widens smoothly from the joint it hangs on into whatever
// has swollen at the far end, so a huge fist is the end of his arm and never a block on a stick.
import { BackSide, BufferAttribute, BufferGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';

const RINGS = 10;
/** Round a square with its corners cut off. */
const CUT = 0.72;
const SECTION = [[1, CUT], [CUT, 1], [-CUT, 1], [-1, CUT], [-1, -CUT], [-CUT, -1], [CUT, -1], [1, -CUT]] as const;
/** As much deeper than wide as his fist is. */
const DEPTH = 0.885;
/** The skin goes a little way into the joint it starts at. */
const TUCK = 0.03;

/** 0..1 along it, how far from thin to wide: slim for a while, then all the way out. */
export const flare = (t: number): number => MathUtils.lerp(t, MathUtils.smoothstep(t, 0, 1), 0.35) ** 1.7;

export interface SleeveLook {
  color: number;
  roughness?: number;
  emissive?: number;
  /** An outline this thick, in this colour. */
  edge?: number;
  line?: number;
}

export class Sleeve {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly shell: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private from = -1;
  private to = -1;

  /** Hangs down (-Y) from its joint for `long`. */
  constructor(private readonly long: number, private readonly look: SleeveLook) {
    const { color, roughness = 0.62, emissive = 0, edge, line = 0 } = look;
    this.mesh = new Mesh(tube(), new MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: emissive, flatShading: true }));
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'Sleeve';
    if (!edge) return;
    this.shell = new Mesh(tube(), new MeshBasicMaterial({ color: line, side: BackSide }));
    this.shell.frustumCulled = false;
    this.mesh.add(this.shell);
  }

  /** Half its width at the joint and at the far end, in the joint's own space. */
  shape(from: number, to: number): void {
    if (from === this.from && to === this.to) return;
    this.from = from;
    this.to = to;
    this.write(this.mesh, 0);
    if (this.shell) this.write(this.shell, this.look.edge!);
  }

  private write(mesh: Mesh<BufferGeometry>, edge: number): void {
    const at = mesh.geometry.getAttribute('position') as BufferAttribute;
    for (let r = 0, i = 0; r < RINGS; r++) {
      const t = r / (RINGS - 1);
      const half = MathUtils.lerp(this.from, this.to, flare(t)) + edge;
      const y = -MathUtils.lerp(-TUCK, this.long, t);
      for (const [x, z] of SECTION) at.setXYZ(i++, x * half, y, z * half * DEPTH);
    }
    at.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    for (const mesh of [this.mesh, this.shell]) {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
    }
  }
}

function tube(): BufferGeometry {
  const sides = SECTION.length, index: number[] = [];
  for (let r = 0; r < RINGS - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * sides + s, b = r * sides + (s + 1) % sides;
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(RINGS * sides * 3), 3));
  geometry.setIndex(index);
  return geometry;
}
