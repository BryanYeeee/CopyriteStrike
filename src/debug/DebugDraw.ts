// Immediate-mode debug lines (docs/tuning-and-debug.md §9). Nothing is kept between frames.
import * as THREE from 'three';
import type { DebugTuning } from '../config/sections/debug';

const MAX_VERTICES = 8192;
const SEGMENTS = 16;

export type DrawCategory =
  | 'velocity' | 'capsule' | 'groundProbe' | 'anchors' | 'collisionNormals';

const SETTING = {
  velocity: 'showVelocity',
  capsule: 'showCapsule',
  groundProbe: 'showGroundProbe',
  anchors: 'showAnchors',
  collisionNormals: 'showCollisionNormals',
} as const;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _side = new THREE.Vector3();
const _color = new THREE.Color();

export class DebugDraw {
  private readonly positions = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3);
  private readonly geometry = new THREE.BufferGeometry();
  private count = 0;

  constructor(
    scene: THREE.Scene,
    private readonly settings: DebugTuning,
  ) {
    this.positions.setUsage(THREE.DynamicDrawUsage);
    this.colors.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positions).setAttribute('color', this.colors);
    this.geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({
      vertexColors: true, depthTest: false, transparent: true, fog: false, toneMapped: false,
    });
    const lines = new THREE.LineSegments(this.geometry, material);
    lines.frustumCulled = false;
    lines.renderOrder = 100;
    scene.add(lines);
  }

  /** The gameplay line, shown independently of the debug switch. */
  get showTether(): boolean {
    return this.settings.showTether;
  }

  /** Callers guard with this, so disabled categories cost nothing. */
  on(category: DrawCategory): boolean {
    return this.settings.drawEnabled && this.settings[SETTING[category]];
  }

  line(from: THREE.Vector3, to: THREE.Vector3, color: number): void {
    if (this.count + 2 > MAX_VERTICES) return;
    _color.setHex(color);
    for (const point of [from, to]) {
      this.positions.setXYZ(this.count, point.x, point.y, point.z);
      this.colors.setXYZ(this.count, _color.r, _color.g, _color.b);
      this.count++;
    }
  }

  cross(at: THREE.Vector3, size: number, color: number): void {
    for (const axis of ['x', 'y', 'z'] as const) {
      _a.copy(at)[axis] -= size;
      _b.copy(at)[axis] += size;
      this.line(_a, _b, color);
    }
  }

  arrow(from: THREE.Vector3, vector: THREE.Vector3, color: number): void {
    const length = vector.length();
    if (length < 1e-3) return;
    const tip = _tip.copy(from).add(vector);
    this.line(from, tip, color);
    _side.set(vector.z, 0, -vector.x);
    if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
    _side.setLength(Math.min(0.15, length * 0.2));
    const back = _back.copy(tip).addScaledVector(vector, -Math.min(0.25, length * 0.3) / length);
    this.line(tip, _head.copy(back).add(_side), color);
    this.line(tip, _head.copy(back).sub(_side), color);
  }

  circle(center: THREE.Vector3, radius: number, color: number, plane: 'xz' | 'xy' | 'zy' = 'xz'): void {
    const [u, v] = [plane[0] as 'x' | 'z', plane[1] as 'y' | 'z'];
    for (let i = 0; i < SEGMENTS; i++) {
      for (const [target, step] of [[_from, i], [_to, i + 1]] as const) {
        const angle = (step / SEGMENTS) * Math.PI * 2;
        target.copy(center)[u] += Math.cos(angle) * radius;
        target[v] += Math.sin(angle) * radius;
      }
      this.line(_from, _to, color);
    }
  }

  wireSphere(center: THREE.Vector3, radius: number, color: number): void {
    for (const plane of ['xz', 'xy', 'zy'] as const) this.circle(center, radius, color, plane);
  }

  /** A capsule standing on `feet`. */
  wireCapsule(feet: THREE.Vector3, height: number, radius: number, color: number): void {
    const bottom = _bottom.copy(feet).setY(feet.y + radius);
    const top = _top.copy(feet).setY(feet.y + height - radius);
    this.wireSphere(bottom, radius, color);
    this.wireSphere(top, radius, color);
    for (const [dx, dz] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]] as const) {
      _a.set(bottom.x + dx, bottom.y, bottom.z + dz);
      _b.set(top.x + dx, top.y, top.z + dz);
      this.line(_a, _b, color);
    }
  }

  /** Uploads this frame's lines and starts the next one. */
  flush(): void {
    this.geometry.setDrawRange(0, this.count);
    if (this.count > 0) this.positions.needsUpdate = this.colors.needsUpdate = true;
    this.count = 0;
  }
}

const _tip = new THREE.Vector3();
const _back = new THREE.Vector3();
const _head = new THREE.Vector3();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _bottom = new THREE.Vector3();
const _top = new THREE.Vector3();
