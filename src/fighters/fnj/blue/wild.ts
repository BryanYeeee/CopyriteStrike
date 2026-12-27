// The flurry's limbs over time (§14). Each strike outlasts its tick, so two always overlap.
import { MathUtils, Vector3 } from 'three';
import { LIMBS, type Limb } from './limbs';

/** How many ticks a strike's drawing lasts. */
const LASTS = 1.9;
/** The hit is this far through it. */
const HIT = 0.22;

export class Wild {
  private readonly running = [0, 1].map(() => ({ limb: 'fistR' as Limb, age: Infinity, length: 1, aim: new Vector3() }));
  private next = 0;

  start(variant: string | undefined, duration: number, x: number, y: number, z: number): Limb | null {
    const limb = LIMBS.find((l) => l === variant);
    if (!limb) return null;
    const s = this.running[this.next]!;
    this.next = 1 - this.next;
    s.limb = limb;
    s.age = 0;
    s.length = Math.max(0.05, duration * LASTS);
    s.aim.set(x, y, z);
    return limb;
  }

  stop(): void { for (const s of this.running) s.age = Infinity; }

  advance(dt: number): void { for (const s of this.running) s.age += dt; }

  /** 0..1: out in a flash, back more slowly. */
  weight(limb: Limb): number {
    let most = 0;
    for (const s of this.running) {
      const t = s.age / s.length;
      if (s.limb === limb && t < 1) most = Math.max(most, MathUtils.smoothstep(t, 0, HIT) * (1 - MathUtils.smoothstep(t, HIT + 0.15, 1)));
    }
    return most;
  }

  /** 0..1 through it, or 1 when it isn't running. */
  share(limb: Limb): number {
    for (const s of this.running) if (s.limb === limb && s.age < s.length) return s.age / s.length;
    return 1;
  }

  aim(limb: Limb): Readonly<Vector3> {
    for (const s of this.running) if (s.limb === limb && s.age < s.length) return s.aim;
    return this.running[0]!.aim;
  }

  /** The one that shows most. */
  get strongest(): Limb | null {
    const a = this.running[0]!, b = this.running[1]!;
    const x = this.weight(a.limb), y = this.weight(b.limb);
    return x <= 0 && y <= 0 ? null : x >= y ? a.limb : b.limb;
  }
}
