// The wood above the crossbar and the luminous blade share one mesh, anchored at the guard.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';

const WOOD = new THREE.Color(0x82512c);
const HOT = new THREE.Color(0xffb331);
const LIGHT = new THREE.Color(0xffffff);

/** Each ring of the plank widens or narrows into the greatsword's silhouette. */
function shaft(): THREE.BufferGeometry {
  const plank: number[] = [];
  const blade: number[] = [];
  const indices: number[] = [];
  const sections = [[0, 0.22], [0.11, 0.317], [0.78, 0.288], [1, 0]] as const;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a, b, c, a, c, d);
  for (const [y, width] of sections) {
    const start = plank.length / 3;
    for (const [x, z] of corners) {
      plank.push(x * 0.07, y, z * 0.05);
      blade.push(x * width, y, z * width * 0.29);
    }
    if (start === 0) continue;
    for (let i = 0; i < 4; i++) {
      const a = start + i;
      const b = start + (i + 1) % 4;
      quad(a - 4, a, b, b - 4);
    }
  }
  const top = plank.length / 3 - 4;
  quad(0, 1, 2, 3);
  quad(top + 3, top + 2, top + 1, top);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(plank, 3));
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(blade, 3)];
  g.setIndex(indices);
  return g;
}

export class LightBlade {
  readonly root = new THREE.Group();
  readonly material = new THREE.MeshBasicMaterial({ color: WOOD, toneMapped: false });
  private readonly edge = new THREE.Mesh(shaft(), this.material);
  private readonly halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).translate(0, 0.25, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { glow: { value: 0 }, bladeLength: { value: 0 } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform float glow, bladeLength;
        void main() {
          float width = (.29 - .07 * (1. - smoothstep(0., .11, p.y)))
            * (1. - clamp((p.y - .78) / .22, 0., 1.));
          float y = p.y * bladeLength;
          float blade = length(max(vec2(abs(p.x) - width, max(-y, y - bladeLength)), 0.));
          float guard = length(max(abs(vec2(p.x, y)) - vec2(.5, .06), 0.));
          float grip = length(max(abs(vec2(p.x, y + .31)) - vec2(.05, .31), 0.));
          float d = min(blade, min(guard, grip));
          gl_FragColor = vec4(1., .7, .21, glow * pow(max(0., 1. - 1.9 * d), 3.));
        }`,
    }));

  private readonly spill = nightSource(this.halo, 0xffc451, 54, 15);

  constructor() {
    this.spill.to = new THREE.Vector3(0, 1, 0);
    this.halo.name = 'Holy Sword';
    this.edge.name = 'Cross shaft';
    this.root.add(this.edge, this.halo);
  }

  /** `charge` 0..1 burns it brighter and a little wider. */
  update(growth: number, length: number, time: number, charge = 0): void {
    const width = THREE.MathUtils.smoothstep(growth, 0.12, 0.92);
    this.edge.morphTargetInfluences![0] = width;
    this.edge.scale.y = this.halo.scale.y = length;
    this.material.color.copy(WOOD).lerp(HOT, Math.min(1, growth * 4)).lerp(LIGHT, width);
    this.halo.visible = growth > 0;
    this.spill.gain = growth * (1 + charge * 1.2);
    this.halo.scale.x = (0.25 + 0.75 * width) * (1 + 0.35 * charge);
    this.halo.material.uniforms.bladeLength!.value = length;
    this.halo.material.uniforms.glow!.value = Math.min(1, growth * 4) * (0.75 + 0.05 * Math.sin(time * 6) + 0.6 * charge);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.edge.geometry.dispose();
    this.material.dispose();
    this.halo.geometry.dispose();
    this.halo.material.dispose();
  }
}
