import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3 } from 'three';

export type Point = [x: number, y: number, z: number];
export type Ring = [...Point, radius: number, depth?: number];
const X = new Vector3(1, 0, 0),
  Z = new Vector3(0, 0, 1);

/** Build a joint from tapered, faceted profiles. Author points in the rest pose
 * and move the mesh origin to the pivot so its children can articulate later. */
export class Sculpt {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  sweep(hex: number, rings: Ring[], sides = 6): void {
    const color = new Color(hex);
    const points = rings.map(([x, y, z]) => new Vector3(x, y, z));
    const along = new Vector3(),
      u = new Vector3(),
      v = new Vector3();
    const base = this.positions.length / 3;
    for (let i = 0; i < rings.length; i++) {
      const [x, y, z, w, d = w] = rings[i];
      along.subVectors(points[Math.min(i + 1, rings.length - 1)], points[Math.max(0, i - 1)]).normalize();
      // Transport the cross-section through a bend without twisting the facets.
      if (!i || Math.abs(u.dot(along)) > 0.995) u.copy(Math.abs(along.x) < 0.88 ? X : Z);
      u.addScaledVector(along, -u.dot(along)).normalize();
      v.crossVectors(along, u);
      for (let k = 0; k < sides; k++) {
        const angle = ((k + 0.5) * 2 * Math.PI) / sides;
        const a = w * Math.cos(angle),
          b = d * Math.sin(angle);
        this.positions.push(x + a * u.x + b * v.x, y + a * u.y + b * v.y, z + a * u.z + b * v.z);
        const shade = 0.94 + 0.09 * Math.sin(k * 2.4) + (0.08 * i) / (rings.length - 1);
        this.colors.push(color.r * shade, color.g * shade, color.b * shade);
        if (i === 0) continue;
        const j = base + (i - 1) * sides;
        const p = j + k,
          q = j + ((k + 1) % sides);
        this.indices.push(p, q, p + sides, q, q + sides, p + sides);
      }
    }
    const end = base + (rings.length - 1) * sides;
    for (let k = 1; k < sides - 1; k++) {
      this.indices.push(base, base + k + 1, base + k, end, end + k, end + k + 1);
    }
  }

  mesh(name: string, pivot: Point, material: MeshStandardMaterial): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
    const flat = geometry.toNonIndexed();
    flat.computeVertexNormals();
    const mesh = new Mesh(flat, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
