// One broad boomerang of wind per slash. Render only.
import { publishInstances } from '../vfx/instances';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  Vector3,
} from 'three';
import type { Projectile, Projectiles } from '../../../combat/Projectiles';
import { SLASH_KIND } from './SlashMove';

const BLADES = 24;
const WIDTH = 6;
const UP = new Vector3(0, 1, 0);

const forward = new Vector3();
const right = new Vector3();
const lift = new Vector3();
const axis = new Vector3();
const normal = new Vector3();
const back = new Vector3();
const scale = new Vector3();
const matrix = new Matrix4();

/** A boomerang lying in X/Z: one smooth curve, the elbow leading at -Z, tapering to two points. */
function boomerang(): BufferGeometry {
  const steps = 32;
  const positions: number[] = [];
  const edge = (i: number): [number, number, number] => {
    const u = i / steps - 0.5;
    const z = 2.8 * (2 * u) ** 2 - 1;
    return [u * WIDTH, z, z + 1.3 * Math.max(0, 1 - (2 * u) ** 2) ** 0.7];
  };
  for (let i = 0; i < steps; i++) {
    const [x0, f0, b0] = edge(i);
    const [x1, f1, b1] = edge(i + 1);
    positions.push(x0, 0, f0, x1, 0, f1, x1, 0, b1, x0, 0, f0, x1, 0, b1, x0, 0, b0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

export class SlashView {
  readonly root = new Group();
  private readonly mesh = new InstancedMesh(boomerang(), new MeshBasicMaterial({
    color: 0xfff1cf, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
  }), BLADES);

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.userData.skipSoulMask = true;
    this.root.add(this.mesh);
  }

  update(projectiles: Projectiles): void {
    this.updateShots(projectiles.all, SLASH_KIND);
  }

  updateShots(shots: Iterable<Projectile>, kind: string): void {
    this.mesh.count = 0;
    for (const p of shots) {
      if (!p.alive || p.kind.id !== kind || this.mesh.count >= BLADES) continue;
      forward.copy(p.velocity).normalize();
      right.crossVectors(forward, UP);
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      right.normalize();
      lift.crossVectors(right, forward);
      // Tipped across the line of flight: side 1 runs high-right to low-left.
      axis.copy(right).addScaledVector(lift, p.power).normalize();
      // The curve is tipped up out of the line of flight, or from behind it would be a thin line.
      normal.crossVectors(forward, axis);
      if (normal.y < 0) normal.negate();
      back.copy(forward).multiplyScalar(-0.45).addScaledVector(normal, -0.9).normalize();
      normal.crossVectors(back, axis);
      // It opens out as it leaves the fan.
      matrix.makeBasis(axis, normal, back).scale(scale.setScalar(Math.min(1, 0.45 + p.age * 4)));
      this.mesh.setMatrixAt(this.mesh.count++, matrix.setPosition(p.position));
    }
    publishInstances(this.mesh);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }

  reset(): void {
    this.mesh.count = 0;
  }
}
