import { nightSource } from '../render/NightLights';
import * as THREE from 'three';

// A fading ribbon between consecutive blade positions, in world space.
const COUNT = 32;
const LIFE = 0.155;
const _base = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _point = new THREE.Vector3();
const _direction = new THREE.Vector3();

export class SwordTrail {
  private readonly positions = new THREE.BufferAttribute(new Float32Array(COUNT * 6), 3);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(COUNT * 8), 4);
  private readonly age = new Float32Array(COUNT).fill(LIFE);
  private readonly lastBase = new THREE.Vector3();
  private readonly lastAxis = new THREE.Vector3();
  private tracking = false;
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));

  private readonly spill = nightSource(this.mesh, 0xffaf31, 16, 8);
  private readonly inner = new THREE.Color(1, 0.4, 0.05);
  private readonly edge = new THREE.Color(1, 0.84, 0.35);

  setColor(color: number): void {
    this.spill.color = color;
    this.inner.setHex(color);
    this.edge.setRGB(1, 1, 1).lerp(this.inner, 0.84);
  }

  constructor() {
    const indices: number[] = [];
    for (let i = 2; i < COUNT * 2; i += 2) indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
    this.mesh.geometry.setIndex(indices);
    this.mesh.geometry.setAttribute('position', this.positions);
    this.mesh.geometry.setAttribute('color', this.colors);
    this.mesh.frustumCulled = this.mesh.visible = false;
  }

  update(dt: number, active: boolean, blade: THREE.Object3D, length: number): void {
    if (!active && !this.mesh.visible) return;
    if (active) {
      blade.getWorldPosition(_base);
      _axis.set(0, 1, 0).transformDirection(blade.matrixWorld);
      // Interpolate around the grip so fast sweeps stay round between rendered frames.
      if (!this.tracking) this.age.fill(LIFE);
      const angle = this.tracking ? _axis.angleTo(this.lastAxis) : 0;
      const steps = THREE.MathUtils.clamp(Math.ceil(angle / 0.16), 1, 8);
      this.positions.array.copyWithin(6 * steps, 0);
      this.age.copyWithin(steps, 0);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        this.age[i] = dt * t - dt;
        _point.lerpVectors(_base, this.lastBase, t);
        _direction.lerpVectors(_axis, this.lastAxis, t).normalize();
        _point.addScaledVector(_direction, length * 0.12);
        this.positions.setXYZ(i * 2, _point.x, _point.y, _point.z);
        _point.addScaledVector(_direction, length * 0.84);
        this.positions.setXYZ(i * 2 + 1, _point.x, _point.y, _point.z);
      }
      this.lastBase.copy(_base);
      this.lastAxis.copy(_axis);
      this.positions.needsUpdate = true;
    }
    this.tracking = active;
    let live = 0;
    while (live < COUNT && this.age[live]! + dt < LIFE) {
      const age = this.age[live] = this.age[live]! + dt;
      const a = (1 - age / LIFE) ** 2;
      this.colors.setXYZW(live * 2, this.inner.r, this.inner.g, this.inner.b, 0);
      this.colors.setXYZW(live * 2 + 1, this.edge.r, this.edge.g, this.edge.b, 0.87 * a);
      live++;
    }
    this.colors.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, live - 1) * 6);
    this.mesh.visible = live > 0;
    if (live) {
      this.spill.from.fromBufferAttribute(this.positions, 2 * Math.floor(live / 2) + 1);
      this.spill.gain = 1 - this.age[0] / LIFE;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
