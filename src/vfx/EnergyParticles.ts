// One instanced batch of independent blocks per emitter. Faces use fixed shades
// so silhouettes and depth stay readable under the game's uniform lighting.
import {
  BoxGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Vector3,
} from 'three';

const vertexShader = `
attribute vec4 centerSize;
attribute vec3 style;
attribute vec3 drift;
varying vec4 colorBlock;
void main() {
  // Stretch along local grid axes. A diagonal stream becomes a staircase
  // of overlapping blocks, never a camera-facing ribbon.
  vec3 axis = abs(drift) / max(length(drift), .0001);
  vec3 extent = vec3(.83) + axis * axis * (style.x > 1.5 ? 1.65 : .84);
  vec3 p = centerSize.xyz + position * extent * centerSize.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);

  float band = floor(clamp(style.y,0.,1.) * 3. + .5) / 3.;
  vec3 pigment;
  if (style.x < .5) {
    pigment = mix(vec3(.96,.11,.015), vec3(1.,.82,.07), band);
    if (band > .9) pigment = vec3(1.,.98,.72);
  } else if (style.x < 1.5) {
    pigment = mix(vec3(.06,.36,1.), vec3(.84,1.,1.), band);
  } else if (style.x < 2.5) {
    pigment = mix(vec3(.32,.79,1.), vec3(.98,1.,1.), band);
  } else if (style.x < 3.5) {
    pigment = mix(vec3(.035,.27,.65),vec3(.14,.94,1.),band);
    if (band > .9) pigment = vec3(.94,.99,1.);
  } else {
    pigment = mix(vec3(.29,.005,.065),vec3(1.,.045,.15),band);
  }
  float shade = .83 + .17 * normal.y - .11 * abs(normal.x);
  float alpha = clamp(style.z,0.,1.) * (style.x == 2. ? .48 : .76);
  colorBlock = vec4(pigment * shade * alpha, alpha);
}`;

const fragmentShader = `
varying vec4 colorBlock;
void main() {
  gl_FragColor = colorBlock;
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

const palettes = { fire: 0, lightning: 1, wind: 2, water: 3, blood: 4 } as const;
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
    const block = new BoxGeometry();
    this.geometry.setAttribute('position', block.getAttribute('position'));
    this.geometry.setAttribute('normal', block.getAttribute('normal'));
    this.geometry.setIndex(block.index);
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
    x: number, y: number, z: number, size: number, kind: keyof typeof palettes, heat: number, opacity: number,
    dx: number, dy: number, dz: number,
  ): void {
    const i = this.geometry.instanceCount;
    if (i >= this.centers.count || size <= 0 || opacity <= 0) return;
    this.centers.setXYZW(i, x, y, z, size);
    this.drift.setXYZ(i, dx, dy, dz);
    this.style.setXYZ(i, palettes[kind], heat, opacity);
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
        size, electric ? 'lightning' : 'fire', heat, opacity * Math.sin(Math.PI * life),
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
