// Turns a figure made of many little meshes into one draw call, and one more for its ink outline: colours
// and glow go into the vertices. Render only.
import {
  BackSide, BufferAttribute, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, type BufferGeometry, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _color = new Color();

/** Collects what is under `root`, where it stands now, split into the solid part and the outline. */
export function gather(root: Object3D, solid: BufferGeometry[], lines: BufferGeometry[]): void {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const material = o.material as MeshStandardMaterial | MeshBasicMaterial;
    const source = o.geometry as BufferGeometry;
    const part = source.index ? source.toNonIndexed() : source.clone();
    part.applyMatrix4(o.matrixWorld);
    const count = part.getAttribute('position').count, own = material.vertexColors ? part.getAttribute('color') : null;
    const glow = 'emissiveIntensity' in material ? material.emissiveIntensity : 0;
    const rgba = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      if (own) _color.fromBufferAttribute(own as BufferAttribute, i);
      else _color.copy(material.color);
      rgba.set([_color.r, _color.g, _color.b, glow], i * 4);
    }
    part.setAttribute('color', new BufferAttribute(rgba, 4));
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'color') part.deleteAttribute(name);
    (material.side === BackSide ? lines : solid).push(part);
    if (material.side === DoubleSide) solid.push(flipped(part));
  });
}

/** Seen from the other side. */
function flipped(geometry: BufferGeometry): BufferGeometry {
  const back = geometry.clone();
  for (const name of ['position', 'color']) {
    const { array, itemSize } = back.getAttribute(name) as BufferAttribute;
    for (let i = 0; i < array.length; i += 3 * itemSize) {
      for (let k = 0; k < itemSize; k++) {
        const b = i + itemSize + k, c = b + itemSize, keep = array[b]!;
        array[b] = array[c]!;
        array[c] = keep;
      }
    }
  }
  return back;
}

export function fuse(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  // Lit by facet, so the shader works its normals out itself.
  merged.setAttribute('normal', new BufferAttribute(new Float32Array(merged.getAttribute('position').count * 3), 3));
  return merged;
}

/** Flat facets, each glowing by its colour's alpha. */
export function baked(roughness = 0.5): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vColor.rgb * vColor.a;',
    );
  };
  material.customProgramCacheKey = () => 'fnj-baked';
  return material;
}

export const ink = (): MeshBasicMaterial => new MeshBasicMaterial({ vertexColors: true, side: BackSide });

/** `root` as one mesh, its outline hanging on it, and the pieces freed. */
export function bake(root: Object3D): Mesh {
  const solid: BufferGeometry[] = [], lines: BufferGeometry[] = [];
  gather(root, solid, lines);
  free(root);
  const mesh = new Mesh(fuse(solid), baked());
  mesh.castShadow = true;
  if (lines.length) mesh.add(new Mesh(fuse(lines), ink()));
  return mesh;
}

export function free(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    o.material.dispose();
  });
}
