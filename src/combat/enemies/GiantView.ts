import { Color, DynamicDrawUsage, Group, InstancedMesh, ShaderMaterial, type Vector3 } from 'three';
import { giantArmor } from './giantArmor';
import { CROUCH, GiantRig, SWEEP, SWING } from './GiantRig';
import type { Mannequin } from './Mannequin';

const vertexShader = `
  uniform float night;
  varying vec3 tint;
  void main() {
    mat4 world = modelMatrix * instanceMatrix;
    vec4 p = world * vec4(position,1.);
    vec3 n = normalize(mat3(world) * normal);
    vec3 v = normalize(cameraPosition - p.xyz);
    vec3 l = normalize(vec3(-.47,.78,.415));
    float sun = max(dot(n,l),0.);
    float spec = pow(max(dot(n,normalize(v+l)),0.),28.);
    float rim = pow(1.-max(dot(n,v),0.),3.);
    vec3 sky = mix(vec3(.18,.15,.14),vec3(.38,.49,.7),smoothstep(-.3,.45,reflect(-v,n).y));
    tint = color*(sky+1.18*sun)+vec3(.84,.93,1.)*(.66*spec+.17*rim);
    tint *= mix(vec3(1.),vec3(.32,.42,.62),night);
    if (max(max(color.r,color.g),color.b)>1.) tint = color;
    tint += instanceColor;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const fragmentShader = `
  varying vec3 tint;
  void main() {
    gl_FragColor = vec4(tint,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** One draw per plate assembly across all visible giants, including paired limbs. */
export class GiantView {
  readonly root = new Group();
  private readonly rig = new GiantRig();
  private readonly flash = new Color();
  private readonly material = new ShaderMaterial({ vertexShader, fragmentShader, vertexColors: true, uniforms: { night: { value: 0 } } });
  private readonly parts = new Map<keyof ReturnType<typeof giantArmor>, InstancedMesh>();

  constructor(capacity: number) {
    const armor = giantArmor();
    for (const name of Object.keys(armor) as (keyof typeof armor)[]) {
      const mesh = new InstancedMesh(armor[name], this.material, capacity * (name in this.rig.left ? 2 : 1));
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.setColorAt(0, this.flash);
      mesh.instanceColor!.setUsage(DynamicDrawUsage);
      this.parts.set(name, mesh);
      this.root.add(mesh);
    }
    this.begin();
  }

  begin(night = false): void {
    this.material.uniforms.night.value = Number(night);
    for (const mesh of this.parts.values()) mesh.count = 0;
  }

  add(m: Mannequin, feet: Vector3): void {
    const time = m.phase === 'sweep' ? SWEEP - m.remaining : 0;
    const warning = time <= CROUCH ? time / CROUCH : Math.max(0, 1 - (time - CROUCH) / SWING);
    this.rig.pose(m, feet, time);
    for (const [name, mesh] of this.parts) {
      const signal = m.hitstop > 0 ? 1 : warning * (name === 'forearm' ? 1 : 0.28);
      this.flash.setRGB(signal, signal * 0.13, 0);
      if (name === 'chest' || name === 'head' || name === 'pelvis') {
        mesh.setMatrixAt(mesh.count, this.rig[name]);
        mesh.setColorAt(mesh.count++, this.flash);
      } else {
        mesh.setMatrixAt(mesh.count, this.rig.left[name]);
        mesh.setColorAt(mesh.count++, this.flash);
        mesh.setMatrixAt(mesh.count, this.rig.right[name]);
        mesh.setColorAt(mesh.count++, this.flash);
      }
    }
  }

  finish(): void {
    for (const mesh of this.parts.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.parts.values()) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.material.dispose();
  }
}
