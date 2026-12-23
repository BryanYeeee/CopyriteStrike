// An original little spider-bot: rounded body, six bent legs, a teal eye band, two thrusters.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { angleDelta, damp } from '../../../core/math';
import { PALETTE } from '../../../render/atmosphere';
import type { SpiderDroneTuning } from './tuning';

const LEGS = 6;
const SMOOTHING = 30;
const BANK = 0.03;
const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _position = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _velocity = new THREE.Vector3();

/** One leg reaching along +X: up to the knee, then down to the tip. */
function legGeometry(): THREE.BufferGeometry {
  const upper = new THREE.BoxGeometry(0.3, 0.035, 0.035).rotateZ(0.6).translate(0.12, 0.08, 0);
  const lower = new THREE.BoxGeometry(0.34, 0.028, 0.028).rotateZ(-1.1).translate(0.32, 0.02, 0);
  return mergeGeometries([upper, lower]);
}

export class DroneView {
  readonly root = new THREE.Group();
  private readonly shell = new THREE.MeshStandardMaterial({ color: 0x3a4052, roughness: 0.5 });
  private readonly legs = new THREE.InstancedMesh(legGeometry(), this.shell, LEGS);
  private readonly last = new THREE.Vector3();
  private placed = false;
  private time = 0;
  private yaw = 0;

  constructor(private readonly tuning: SpiderDroneTuning) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12).scale(1, 0.7, 1.2), this.shell);
    const glow = new THREE.MeshBasicMaterial({ color: PALETTE.accent });
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), glow);
    eye.position.set(0, 0.04, -0.25);
    const jets = mergeGeometries([
      new THREE.SphereGeometry(0.055, 8, 6).translate(-0.1, -0.17, 0.08),
      new THREE.SphereGeometry(0.055, 8, 6).translate(0.1, -0.17, 0.08),
    ]);
    const thrusters = new THREE.Mesh(jets, new THREE.MeshBasicMaterial({
      color: PALETTE.electric, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.legs.frustumCulled = false;
    nightSource(eye, PALETTE.accent, 0.4, 1.8);
    nightSource(thrusters, 0x47ceff, 6, 5).from.y = -0.2;
    this.root.add(body, eye, thrusters, this.legs);
    this.root.visible = false;
  }

  update(position: THREE.Vector3, frameDt: number): void {
    if (frameDt <= 0) return;
    this.time += frameDt;
    if (!this.placed) {
      this.root.position.copy(position);
      this.last.copy(position);
      this.placed = this.root.visible = true;
    }
    this.root.scale.setScalar(this.tuning.droneSize);
    this.root.position.lerp(position, 1 - Math.exp(-SMOOTHING * frameDt));
    _velocity.copy(this.root.position).sub(this.last).divideScalar(frameDt);
    this.last.copy(this.root.position);
    const speed = Math.hypot(_velocity.x, _velocity.z);
    if (speed > 0.5) {
      const heading = Math.atan2(-_velocity.x, -_velocity.z);
      this.yaw += angleDelta(this.yaw, heading) * (1 - Math.exp(-6 * frameDt));
    }
    const lean = damp(this.root.rotation.x, -Math.min(0.5, speed * BANK), 6, frameDt);
    this.root.rotation.set(lean, this.yaw, 0, 'YXZ');
    this.twitch();
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }

  private twitch(): void {
    for (let i = 0; i < LEGS; i++) {
      const side = i < 3 ? 1 : -1;
      const spread = ((i % 3) - 1) * 0.6;
      const jerk = Math.sin(this.time * 11 + i * 2.1) * 0.12;
      _euler.set(0, (side > 0 ? 0 : Math.PI) - spread * side, jerk);
      _position.set(side * 0.16, -0.02, spread * 0.22);
      this.legs.setMatrixAt(i, _matrix.compose(_position, _quat.setFromEuler(_euler), _one));
    }
    this.legs.instanceMatrix.needsUpdate = true;
  }
}
