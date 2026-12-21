// The head (docs/characters/m-man.md §5.1): sharp jaw, cleft chin, grin, catchlights and the
// sparkle at the corner of the grin. Original design. Presentation only.
import * as THREE from 'three';
import { defineSection, num, type SectionValues } from '../../config/params';
import type { RigPart } from '../../presentation/ProceduralRig';

const skin = 0xc98b60;
const skinShade = 0xa96c47;
const lip = 0x68382a;
const hair = 0x211b20;
const tooth = 0xfffdf4;

export const faceSection = defineSection({
  id: 'face', label: 'Face', scope: 'fighter', order: 62, collapsed: true,
  params: {
    sparkleEvery: num('Sparkle every', 4, 1, 12, 0.5, 's'),
    sparkleTime: num('Sparkle time', 0.3, 0.05, 0.9, 0.05, 's'),
    sparkleSize: num('Sparkle size', 0.09, 0, 0.27, 0.01, 'm'),
  },
});
export type FaceTuning = SectionValues<typeof faceSection>;

function box(
  color: number, size: RigPart['size'], at: RigPart['at'], tilt = 0,
): RigPart {
  return { joint: 'head', color, size, at, rotate: [0, 0, tilt] };
}

export function headParts(): RigPart[] {
  const parts = [
    // Skull above, hollow cheeks, then a jaw that is the widest part of the lower face.
    box(skin, [0.232, 0.16, 0.25], [0, 0.162, 0]),
    box(skin, [0.19, 0.09, 0.23], [0, 0.05, -0.004]),
    // The chin: two flat blocks with a thin dark cleft.
    box(skin, [0.07, 0.056, 0.07], [-0.038, -0.006, -0.108]),
    box(skin, [0.07, 0.056, 0.07], [0.038, -0.006, -0.108]),
    box(skinShade, [0.008, 0.046, 0.06], [0, -0.008, -0.108]),
    box(skin, [0.13, 0.04, 0.17], [0, -0.004, -0.01]),
    // Nose.
    box(0xd69566, [0.033, 0.046, 0.03], [0, 0.098, -0.132]),
    // The grin: a bar of upper teeth, lips under it, corners tilted up, higher on his left.
    box(tooth, [0.092, 0.022, 0.012], [0, 0.055, -0.122]),
    box(lip, [0.092, 0.009, 0.012], [0, 0.04, -0.122]),
    box(lip, [0.03, 0.01, 0.012], [-0.056, 0.062, -0.121], -0.62),
    box(lip, [0.026, 0.01, 0.012], [0.054, 0.056, -0.121], 0.4),
    box(skinShade, [0.01, 0.012, 0.008], [-0.078, 0.058, -0.117]),
    box(skinShade, [0.01, 0.012, 0.008], [0.076, 0.052, -0.117]),
    // A swept quiff over short, grey temples.
    box(hair, [0.26, 0.058, 0.269], [0, 0.232, 0.005]),
    box(hair, [0.263, 0.19, 0.068], [0, 0.145, 0.109]),
    box(hair, [0.208, 0.102, 0.215], [-0.006, 0.255, -0.052], 0.22),
    box(0x382931, [0.144, 0.072, 0.177], [0.024, 0.293, -0.071], 0.32),
    box(hair, [0.061, 0.092, 0.184], [0.074, 0.295, -0.075], 0.48),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      // Two angled jaw planes, tapering in to the chin.
      box(skin, [0.05, 0.095, 0.17], [s * 0.093, 0.022, -0.035], s * 0.62),
      box(skin, [0.052, 0.04, 0.1], [s * 0.078, -0.004, -0.076], s * 0.2),
      box(hair, [0.026, 0.111, 0.177], [s * 0.119, 0.174, 0.015]),
      box(0x76666a, [0.014, 0.048, 0.123], [s * 0.129, 0.15, 0.002]),
      box(hair, [0.082, 0.02, 0.013], [s * 0.055, 0.17, -0.128], s * 0.14),
      box(hair, [0.046, 0.02, 0.012], [s * 0.054, 0.133, -0.127]),
      box(tooth, [0.01, 0.009, 0.006], [s * 0.054 - 0.009, 0.137, -0.133]),
    );
  }
  return parts;
}

/** Red fire in his eyes for laser eyes and heat vision. Mount it on the head joint. */
export class EyeGlow {
  readonly object = new THREE.Group();
  private readonly geometry = new THREE.SphereGeometry(1, 10, 8);
  private readonly core = new THREE.MeshBasicMaterial({ color: 0xffd9c8 });
  private readonly halo = new THREE.MeshBasicMaterial({
    color: 0xff2a1f, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private readonly halos: THREE.Mesh[] = [];
  private lit = 0;
  private time = 0;

  constructor() {
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.054, 0.134, -0.138);
      const core = new THREE.Mesh(this.geometry, this.core);
      core.scale.set(0.019, 0.01, 0.008);
      const halo = new THREE.Mesh(this.geometry, this.halo);
      this.halos.push(halo);
      eye.add(core, halo);
      this.object.add(eye);
    }
    this.object.visible = false;
  }

  update(dt: number, on: boolean): void {
    this.time += dt;
    this.lit = THREE.MathUtils.clamp(this.lit + (on ? dt : -dt) / 0.12, 0, 1);
    this.object.visible = this.lit > 0;
    const flicker = 1 + 0.18 * Math.sin(this.time * 38);
    for (const halo of this.halos) halo.scale.set(0.032 * flicker, 0.018 * flicker, 0.012).multiplyScalar(this.lit);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.geometry.dispose();
    this.core.dispose();
    this.halo.dispose();
  }
}

/** A four-point glint that pops, turns a little and goes. Mount it on the head joint. */
export class Sparkle {
  readonly object = new THREE.Group();
  private readonly geometry = new THREE.PlaneGeometry(1, 0.14);
  private readonly material = new THREE.MeshBasicMaterial({
    color: 0xfff0b8, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  private age = Infinity;
  private idle = 0;

  constructor() {
    for (const roll of [0, Math.PI / 2]) {
      const ray = new THREE.Mesh(this.geometry, this.material);
      ray.rotation.z = roll;
      this.object.add(ray);
    }
    this.object.position.set(-0.075, 0.062, -0.145);
    this.object.visible = false;
  }

  pop(): void {
    this.age = 0;
  }

  update(dt: number, idle: boolean, tuning: FaceTuning): void {
    this.idle = idle ? this.idle + dt : 0;
    if (this.idle >= tuning.sparkleEvery) {
      this.idle = 0;
      this.pop();
    }
    this.age += dt;
    const t = this.age / tuning.sparkleTime;
    this.object.visible = t < 1;
    if (!this.object.visible) return;
    // Sizes are in metres; the head is scaled with the rig, close enough to 1 to ignore.
    this.object.scale.setScalar(Math.max(1e-3, Math.sin(Math.PI * t) * tuning.sparkleSize * 2));
    this.object.rotation.z = t * 1.2;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
