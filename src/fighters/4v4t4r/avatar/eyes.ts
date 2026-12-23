// The lit eyes of the Avatar State: white blocks with a blue glow. Render only.
import { nightSource } from '../../../render/NightLights';
import { AdditiveBlending, BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';

/** Seconds the light takes to fade. */
const FADE = 0.3;

export class AvatarEyes {
  lit = false;
  private level = 0;
  private flare = 0;
  private readonly eyes = new Group();
  private readonly white = new MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false });
  private readonly glow = new MeshBasicMaterial({
    color: 0x3fa8ff, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
  });

  constructor(rig: ProceduralRig) {
    for (const side of [-1, 1]) {
      const eye = new Mesh(new BoxGeometry(0.06, 0.028, 0.012), this.white);
      const halo = new Mesh(new BoxGeometry(0.11, 0.07, 0.006), this.glow);
      eye.position.set(side * 0.055, 0.12, -0.135);
      halo.position.copy(eye.position);
      for (const mesh of [eye, halo]) {
        mesh.userData.skipSoulMask = true;
        this.eyes.add(mesh);
      }
    }
    this.eyes.visible = false;
    nightSource(this.eyes, 0x8cc9ff, 1.4, 3, this.white).from.set(0, 0.12, -0.15);
    rig.mount('head', this.eyes);
  }

  get visible(): boolean { return this.eyes.visible; }

  update(dt: number): void {
    if (this.lit && this.level === 0) this.flare = 0.4;
    this.level = this.lit ? 1 : Math.max(0, this.level - dt / FADE);
    this.flare = Math.max(0, this.flare - dt);
    this.eyes.visible = this.level > 0;
    this.white.opacity = this.level;
    this.glow.opacity = 0.5 * this.level * (1 + this.flare * 2);
  }

  dispose(): void {
    for (const mesh of this.eyes.children as Mesh[]) mesh.geometry.dispose();
    this.white.dispose();
    this.glow.dispose();
  }
}
