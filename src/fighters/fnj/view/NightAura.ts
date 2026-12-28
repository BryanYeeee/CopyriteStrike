// The night sword's violet smoke, and the mist that haste pulls up round F (§9.2).
import { Vector3, type Object3D } from 'three';
import { noise } from '../../../vfx/EnergyParticles';
import { SIZE } from '../duo/formation';
import { Motes } from './Motes';

const BLADE = 14;
const BODY = 46;
/** Along the blade, in the sword's own space (m). */
const BLADE_FROM = 0.25;
const BLADE_TO = 1.4;
const _at = new Vector3();

export class NightAura {
  private readonly motes = new Motes(BLADE * 2 + BODY, 0x5a1fa8, 0.6);
  readonly mesh = this.motes.mesh;
  /** The night sword is in hand. */
  onBlade = false;
  private time = 0;
  private casting = 0;
  private castTime = 0;
  private left = 0;

  haste(variant: string | undefined, duration: number): void {
    this.casting = this.castTime = variant === 'cast' ? duration : 0;
    if (variant !== 'cast') this.left = variant === 'on' ? duration : 0;
  }

  update(dt: number, body: Object3D, blade: Object3D): void {
    this.time += dt;
    this.casting = Math.max(0, this.casting - dt);
    this.left = Math.max(0, this.left - dt);
    const hasted = this.left > 0;
    this.motes.begin();
    if (this.onBlade) this.lick(blade, hasted ? BLADE * 2 : BLADE);
    if (this.casting > 0) this.wrap(body, 1.5 - 1.1 * (1 - this.casting / this.castTime), 2.6);
    else if (hasted) this.wrap(body, 0.42, 1);
    this.motes.end();
  }

  /** Smoke running up the blade and off its tip. */
  private lick(blade: Object3D, count: number): void {
    blade.updateWorldMatrix(true, false);
    for (let i = 0; i < count; i++) {
      const life = (this.time * (0.9 + 0.6 * noise(i)) + noise(i + 31)) % 1;
      const sway = 0.05 + 0.05 * noise(i + 3);
      const angle = i * 2.4 + this.time * 5;
      _at.set(Math.cos(angle) * sway, BLADE_FROM + (BLADE_TO - BLADE_FROM) * life, Math.sin(angle) * sway)
        .applyMatrix4(blade.matrixWorld);
      _at.y += 0.12 * SIZE * life;
      this.motes.add(_at.x, _at.y, _at.z, SIZE * (0.03 + 0.05 * noise(i + 9)) * Math.sin(Math.PI * life));
    }
  }

  /** Mist climbing in a spiral `radius` wide. */
  private wrap(body: Object3D, radius: number, speed: number): void {
    const { x, y, z } = body.position;
    for (let i = 0; i < BODY; i++) {
      const life = (this.time * speed * (0.5 + 0.4 * noise(i + 5)) + noise(i + 71)) % 1;
      const angle = i * 2.4 + this.time * 3 * speed;
      const out = SIZE * radius * (0.85 + 0.3 * noise(i + 17));
      this.motes.add(
        x + Math.cos(angle) * out, y + SIZE * 2 * life, z + Math.sin(angle) * out,
        SIZE * (0.04 + 0.06 * noise(i + 23)) * Math.sin(Math.PI * life),
      );
    }
  }

  dispose(): void { this.motes.dispose(); }
}
