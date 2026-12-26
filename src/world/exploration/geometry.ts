import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function tint(geometry: T.BufferGeometry, hex: number) {
  const color = new T.Color(hex);
  const rgb = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
  geometry.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return geometry;
}

/** Collect static, flat-shaded scenery into one draw call. */
export class Batch {
  private parts: T.BufferGeometry[] = [];

  add(geometry: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    part.deleteAttribute('uv');
    this.parts.push(tint(part.translate(x, y, z), color));
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0) {
    this.add(new T.BoxGeometry(w, h, d).rotateY(yaw), color, x, y, z);
  }

  finish() {
    const merged = mergeGeometries(this.parts);
    this.parts.length = 0;
    return merged;
  }
}
