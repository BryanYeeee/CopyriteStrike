// Webs left stuck on walls: instanced decals that draw their own strands and fade. Render only.
import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { PALETTE } from '../render/atmosphere';
import type { VfxTuning } from './tuning';

const POOL = 64;
/** Off the surface, so it doesn't flicker against it (m). */
const LIFT = 0.02;
/** Share of its life over which a splat fades out. */
const FADE = 0.4;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _quat = new THREE.Quaternion();
const _roll = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _scale = new THREE.Vector3();

const VERTEX = /* glsl */ `
  attribute float alpha;
  varying float vAlpha;
  varying vec2 vPos;
  void main() {
    vAlpha = alpha;
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
/** Eight spokes and two rings, like a small web. */
const FRAGMENT = /* glsl */ `
  uniform vec3 color;
  varying float vAlpha;
  varying vec2 vPos;
  void main() {
    float r = length(vPos);
    float a = atan(vPos.y, vPos.x);
    float spoke = step(abs(sin(a * 4.0)) * r, 0.07);
    float ring = step(abs(r - 0.42), 0.05) + step(abs(r - 0.75), 0.04);
    float core = step(r, 0.18);
    float strand = min(1.0, spoke + ring + core);
    if (strand < 0.5 || r > 1.0 || vAlpha <= 0.0) discard;
    gl_FragColor = vec4(color, vAlpha);
    #include <colorspace_fragment>
  }
`;

export class WebSplats {
  readonly mesh: THREE.InstancedMesh;
  private readonly age = new Float32Array(POOL).fill(Infinity);
  private readonly alpha = new THREE.InstancedBufferAttribute(new Float32Array(POOL), 1);
  private next = 0;

  constructor(
    private readonly tuning: VfxTuning,
    events: EventBus<GameEvents>,
    splats: (kind: string) => boolean,
  ) {
    const geometry = new THREE.CircleGeometry(1, 24);
    geometry.setAttribute('alpha', this.alpha);
    const material = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(PALETTE.web) } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, POOL);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    events.on('combat:impact', (hit) => {
      if (hit.splat ?? splats(hit.kind)) this.add(hit);
    });
  }

  update(frameDt: number): void {
    if (!this.mesh.visible) return;
    const life = this.tuning.splatLife;
    let alive = false;
    for (let i = 0; i < POOL; i++) {
      const age = (this.age[i] = this.age[i]! + frameDt);
      const left = age < life ? Math.min(1, (life - age) / (life * FADE)) : 0;
      this.alpha.setX(i, left);
      alive ||= left > 0;
    }
    this.alpha.needsUpdate = true;
    this.mesh.visible = alive;
  }

  private add({ x, y, z, nx, ny, nz }: GameEvents['combat:impact']): void {
    const i = this.next;
    this.next = (i + 1) % POOL;
    this.age[i] = 0;
    _normal.set(nx, ny, nz).normalize();
    _quat.setFromUnitVectors(Z_AXIS, _normal);
    _quat.multiply(_roll.setFromAxisAngle(Z_AXIS, Math.random() * Math.PI * 2));
    _position.set(x, y, z).addScaledVector(_normal, LIFT);
    const size = this.tuning.splatSize * (0.8 + 0.4 * Math.random());
    this.mesh.setMatrixAt(i, _matrix.compose(_position, _quat, _scale.setScalar(size)));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = true;
  }
}
