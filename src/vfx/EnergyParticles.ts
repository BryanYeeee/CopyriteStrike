// A pool of soft, camera-facing sparks. Each instance is independent, with no faces
// joining neighbouring particles, even along a bolt or around a defensive ring.
import {
  DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Vector3,
} from 'three';

const vertexShader = `
attribute vec4 centerSize;
attribute vec3 style;
attribute vec3 drift;
varying vec2 disc;
varying vec3 ink;
void main() {
  vec4 center = modelViewMatrix * vec4(centerSize.xyz,1.);
  vec3 axis = mat3(modelViewMatrix)*drift;
  float reach = length(axis.xy);
  vec2 along = reach > .0001 ? axis.xy/reach : vec2(1.,0.);
  vec2 across = vec2(-along.y,along.x);
  float tilt = min(1.,reach/max(length(axis),.0001));
  vec2 aspect = mix(vec2(1.),vec2(1.95,.73),tilt);
  vec2 p = position.xy * aspect;
  center.xy += (along*p.x + across*p.y) * centerSize.w * length(modelViewMatrix[0].xyz);
  gl_Position = projectionMatrix * center;
  disc = position.xy;
  ink = style;
}`;

const fragmentShader = `
varying vec2 disc;
varying vec3 ink;
void main() {
  float d = dot(disc,disc);
  if (d >= 1.) discard;
  float heat = ink.y + .19*exp(-18.*d);
  vec3 cool = mix(vec3(1.,.14,.018),vec3(.08,.32,1.),ink.x);
  vec3 warm = mix(vec3(1.,.69,.04),vec3(.09,.84,1.),ink.x);
  vec3 hot = mix(vec3(1.,1.,.75),vec3(.89,1.,1.),ink.x);
  vec3 glow = mix(cool,warm,smoothstep(.12,.62,heat));
  glow = mix(glow,hot,smoothstep(.6,1.,heat));
  float core = exp(-13.*d);
  float halo = max(0.,1.-sqrt(d));
  float alpha = (.62*core+.66*halo)*ink.z;
  // A little additive light near the edge, stronger colour in the centre.
  gl_FragColor = vec4(glow*alpha,alpha*(.76-.35*d));
}`;

function attribute(capacity: number, size: number): InstancedBufferAttribute {
  return new InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(DynamicDrawUsage);
}

// Stable, repeatable scatter independent of frame rate and the simulation's random state.
const scatterTable = Float32Array.from({ length: 4096 }, (_, i) => {
  const value = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
});

export function noise(i: number): number {
  return scatterTable[i % scatterTable.length];
}

export const PARTICLES_PER_STROKE = 16;

export class EnergyParticles {
  private readonly geometry = new InstancedBufferGeometry();
  private readonly drift: InstancedBufferAttribute;
  private readonly centers: InstancedBufferAttribute;
  private readonly style: InstancedBufferAttribute;
  private time = 0;
  private strokeId = 0;
  readonly mesh = new Mesh(this.geometry, new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
    premultipliedAlpha: true,
  }));

  constructor(capacity: number) {
    this.drift = attribute(capacity, 3);
    this.centers = attribute(capacity, 4);
    this.style = attribute(capacity, 3);
    this.geometry.setAttribute('position', new Float32BufferAttribute(
      [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3,
    ));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.setAttribute('drift', this.drift);
    this.geometry.setAttribute('centerSize', this.centers);
    this.geometry.setAttribute('style', this.style);
    this.mesh.frustumCulled = false;
    this.mesh.userData.skipSoulMask = true;
    this.clear();
  }

  clear(time = 0): void {
    this.time = time;
    this.strokeId = 0;
    this.geometry.instanceCount = 0;
    this.mesh.visible = false;
  }

  beginJet(time: number): void {
    this.time = time;
    this.strokeId = 0;
  }

  particle(
    x: number, y: number, z: number, size: number, electric: boolean, heat: number, opacity: number,
    dx: number, dy: number, dz: number,
  ): void {
    const i = this.geometry.instanceCount;
    if (i >= this.centers.count || size <= 0 || opacity <= 0) return;
    this.centers.setXYZW(i, x, y, z, size);
    this.drift.setXYZ(i, dx, dy, dz);
    this.style.setXYZ(i, electric ? 1 : 0, heat, opacity);
    this.geometry.instanceCount++;
  }

  /** Scatter particles along a taper, with a tighter, faster pulse for lightning. */
  stroke(a: Vector3, b: Vector3, r0: number, r1: number, electric: boolean, opacity = 1): void {
    const seed = this.strokeId++ * PARTICLES_PER_STROKE;
    const count = electric ? PARTICLES_PER_STROKE : 12;
    for (let i = 0; i < count; i++) {
      const n = seed + i;
      const life = (noise(n) + this.time * (electric ? 8 : 3.5)) % 1;
      const t = (i + life) / count;
      const radius = r0 + (r1 - r0) * t;
      const scatter = noise(n + 107);
      const spread = radius * scatter * (electric ? 0.34 : 0.98);
      const angle = noise(n + 211) * 6.283 + life * 1.8;
      const size = radius * (0.16 + noise(n + 401) * 0.33) + Math.min(0.032, radius * 0.55);
      const heat = 1 - scatter * (electric ? 0.76 : 1);
      this.particle(
        a.x + (b.x - a.x) * t + spread * Math.cos(angle),
        a.y + (b.y - a.y) * t + spread * Math.sin(angle),
        a.z + (b.z - a.z) * t + spread * (noise(n + 67) * 2 - 1),
        size, electric, heat, opacity * Math.sin(Math.PI * life),
        b.x - a.x, b.y - a.y, b.z - a.z,
      );
    }
  }

  flush(): void {
    const count = this.geometry.instanceCount;
    this.mesh.visible = count > 0;
    if (!count) return;
    this.upload(this.centers, count);
    this.upload(this.style, count);
    this.upload(this.drift, count);
  }

  private upload(attr: InstancedBufferAttribute, count: number): void {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
