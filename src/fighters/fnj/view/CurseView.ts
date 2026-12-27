// Dark smoke climbing whoever is cursed, thicker with every stack.
import type { CombatWorld } from '../../../combat/CombatWorld';
import { noise } from '../../../vfx/EnergyParticles';
import { Motes } from './Motes';

const PER_STACK = 4;
const MOTES = 320;
/** The training dummy's height, which the mote sizes suit (m). */
const USUAL_HEIGHT = 1.9;

export class CurseView {
  private readonly motes = new Motes(MOTES, 0x2b0f4a, 0.7);
  readonly mesh = this.motes.mesh;
  private time = 0;

  update(combat: CombatWorld, dt: number): void {
    this.time += dt;
    this.motes.begin();
    for (const c of combat.all) {
      const count = combat.effectsFor(c.id).curse * PER_STACK;
      for (let i = 0; i < count; i++) {
        const life = (this.time * (0.5 + 0.4 * noise(i)) + noise(i + 53)) % 1;
        const angle = i * 2.4 + this.time * 1.4;
        const out = c.radius * (1.05 + 0.45 * noise(i + 11)) * (1 - 0.35 * life);
        this.motes.add(
          c.position.x + Math.cos(angle) * out, c.position.y + c.height * life * 1.1, c.position.z + Math.sin(angle) * out,
          (0.07 + 0.1 * noise(i + 7)) * Math.sin(Math.PI * life) * c.height / USUAL_HEIGHT,
        );
      }
    }
    this.motes.end();
  }

  dispose(): void { this.motes.dispose(); }
}
