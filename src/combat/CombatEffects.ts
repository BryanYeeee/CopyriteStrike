export type EffectKind = 'burn' | 'curse' | 'slow' | 'root' | 'speed' | 'regen' | 'damageBoost' | 'damageBuffer';
export type PeriodicKind = 'burn' | 'curse' | 'regen';

export interface TimedEffect {
  kind: EffectKind;
  /** For `curse`, how many stacks. */
  magnitude: number;
  duration: number;
  interval?: number;
}

export type CombatEffectsView = Readonly<Record<EffectKind, number>>;

interface Contribution extends TimedEffect {
  source: string;
}

const empty: CombatEffectsView = Object.freeze({
  burn: 0, curse: 0, slow: 0, root: 0, speed: 0, regen: 0, damageBoost: 0, damageBuffer: 0,
});
const periodic: readonly PeriodicKind[] = ['burn', 'curse', 'regen'];
const epsilon = 1e-8;

interface ActorEffects {
  contributions: Contribution[];
  view: Record<EffectKind, number>;
  next: Record<PeriodicKind, number>;
}

function refresh(bucket: ActorEffects): void {
  Object.assign(bucket.view, empty);
  for (const effect of bucket.contributions) {
    bucket.view[effect.kind] = Math.max(bucket.view[effect.kind], effect.magnitude);
  }
}

export class CombatEffects {
  private readonly actors = new Map<string, ActorEffects>();

  get(id: string): CombatEffectsView {
    return this.actors.get(id)?.view ?? empty;
  }

  apply(target: string, source: string, effect: TimedEffect): void {
    if (!(effect.duration > 0 && effect.magnitude > 0)) return;
    let bucket = this.actors.get(target);
    if (!bucket) {
      bucket = { contributions: [], view: { ...empty }, next: { burn: 0, curse: 0, regen: 0 } };
      this.actors.set(target, bucket);
    }
    const previous = bucket.contributions.find((entry) => entry.kind === effect.kind && entry.source === source);
    // A one-tick channel refresh must not cut short an existing timed root.
    if (previous && effect.kind === 'root' && previous.duration > effect.duration) return;
    if (previous) Object.assign(previous, effect);
    else bucket.contributions.push({ ...effect, source });
    if (effect.kind === 'burn' || effect.kind === 'curse' || effect.kind === 'regen') {
      if (bucket.next[effect.kind] <= 0) bucket.next[effect.kind] = this.interval(effect);
    }
    refresh(bucket);
  }

  absorb(target: string, damage: number): number {
    const bucket = this.actors.get(target);
    if (!bucket || bucket.view.damageBuffer === 0) return damage;
    const absorbed = Math.min(damage, bucket.view.damageBuffer);
    for (const effect of bucket.contributions) {
      if (effect.kind === 'damageBuffer') effect.magnitude = Math.max(0, effect.magnitude - absorbed);
    }
    refresh(bucket);
    return damage - absorbed;
  }

  clear(id: string): void {
    this.actors.delete(id);
    for (const [target, bucket] of this.actors) {
      const entries = bucket.contributions;
      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i]!.source === id) entries.splice(i, 1);
      }
      this.clean(target, bucket);
    }
  }

  tick(dt: number, apply: (id: string, kind: PeriodicKind, magnitude: number, source: string) => void): void {
    for (const [target, bucket] of this.actors) {
      const entries = bucket.contributions;
      for (const kind of periodic) {
        let next = bucket.next[kind];
        while (next > 0 && next <= dt + epsilon) {
          let strongest: Contribution | undefined;
          for (const candidate of entries) {
            if (candidate.kind !== kind || candidate.duration + epsilon < next) continue;
            if (!strongest || candidate.magnitude > strongest.magnitude) strongest = candidate;
          }
          if (!strongest) break;
          apply(target, kind, strongest.magnitude, strongest.source);
          next += this.interval(strongest);
        }
        bucket.next[kind] = Math.max(epsilon, next - dt);
      }
      for (let i = entries.length - 1; i >= 0; i--) {
        const effect = entries[i]!;
        effect.duration -= dt;
        if (effect.duration <= epsilon) entries.splice(i, 1);
      }
      this.clean(target, bucket);
    }
  }

  private clean(target: string, bucket: ActorEffects): void {
    if (bucket.contributions.length === 0) {
      this.actors.delete(target);
      return;
    }
    refresh(bucket);
    for (const kind of periodic) {
      if (!bucket.view[kind]) bucket.next[kind] = 0;
    }
  }

  private interval(effect: TimedEffect): number {
    return Math.max(0.05, effect.interval ?? 0.5);
  }
}
