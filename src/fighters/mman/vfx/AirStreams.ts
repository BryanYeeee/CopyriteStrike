// Thin wind streaks trailing from fists, feet and shoulders (docs/characters/m-man.md §6.3).
// One instanced draw, held in the figure's own space so remote figures get it too.
import * as THREE from 'three';
import { defineSection, num, type SectionValues } from '../../../config/params';

export const streamsSection = defineSection({
  id: 'streams', label: 'Air streams', scope: 'fighter', order: 67, collapsed: true,
  params: {
    streamMinSpeed: num('From speed', 10, 0, 30, 1, 'm/s'),
    streamLength: num('Length per 10 m/s', 1.2, 0, 3.6, 0.1, 'm'),
    streamCount: num('Streaks', 10, 0, 24, 1),
  },
});
export type StreamsTuning = SectionValues<typeof streamsSection>;

const MAX = 24;
const FORWARD = new THREE.Vector3(0, 0, 1);
const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _direction = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _turn = new THREE.Quaternion();

export class AirStreams {
  private readonly geometry = new THREE.BoxGeometry(0.018, 0.018, 1);
  private readonly material = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  readonly mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX);
  private time = 0;

  constructor() {
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  /** `sources` are world points; `stretch` doubles the streaks in a zoom. */
  update(
    root: THREE.Object3D, sources: readonly THREE.Vector3[], velocity: THREE.Vector3,
    active: boolean, stretch: number, dt: number, t: StreamsTuning,
  ): void {
    this.time += dt;
    const speed = velocity.length();
    const count = active && speed >= t.streamMinSpeed ? Math.min(MAX, Math.round(t.streamCount)) : 0;
    this.mesh.count = count;
    if (!count) return;
    root.updateWorldMatrix(true, false);
    _turn.copy(root.quaternion).invert();
    _direction.copy(velocity).divideScalar(speed).applyQuaternion(_turn).negate();
    _turn.setFromUnitVectors(FORWARD, _direction);
    const scale = root.scale.x || 1;
    const length = (t.streamLength * speed * stretch) / 10 / scale;
    this.material.opacity = 0.5 * Math.min(1, 0.35 + (speed - t.streamMinSpeed) / 14);
    for (let i = 0; i < count; i++) {
      // Each streak runs out along its own cycle, offset so they never pulse together.
      const phase = (this.time * 3.1 + i * 0.618) % 1;
      const own = length * (0.45 + 0.55 * Math.sin(Math.PI * phase));
      root.worldToLocal(_position.copy(sources[i % sources.length]!));
      _position.x += 0.11 * Math.sin(i * 2.4);
      _position.y += 0.11 * Math.cos(i * 1.7);
      _position.addScaledVector(_direction, own / 2 + phase * length * 0.35);
      _scale.set(1, 1, Math.max(1e-3, own));
      this.mesh.setMatrixAt(i, _matrix.compose(_position, _turn, _scale));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
