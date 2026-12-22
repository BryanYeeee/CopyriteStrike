// 4: Music Man (docs/characters/m-man.md §12). Held: he slows, strums, and everyone inside the
// radius is stopped where they are on each pulse.
import { Vector3 } from 'three';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { overlayTuning } from '../../../movement/tuningOverlay';
import type { MovementTuningSet } from '../../../movement/tuning';
import { Cooldown } from '../../Cooldown';
import { MMAN_ICONS } from '../icons';
import type { AbilityContext, AbilityModule, AbilityStatus, AbilitySlot } from '../../types';
import { FLIGHT, type Flight } from '../flight';
import { musicSection, type MusicTuning } from './tuning';

export const MUSIC = 'mman.music';
const STATES = ['ground', 'air', FLIGHT];
/** Just enough of a launch to stop them where they are. */
const NUDGE = 0.1;

const _dir = new Vector3();
const _at = new Vector3();
const _centre = new Vector3();

export class MusicAbility implements AbilityModule {
  readonly icon = MMAN_ICONS.music;
  readonly id = MUSIC;
  private readonly shown: AbilityStatus = { label: 'Music', cooldown: 0, active: false };
  private readonly cooldown = new Cooldown();
  private tuning!: MusicTuning;
  private set!: MovementTuningSet;
  private ctx!: AbilityContext;
  private playing = false;
  private time = 0;
  private pulseIn = 0;
  private beatIn = 0;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(musicSection, { owner: ctx.def.id });
    const speed = () => this.tuning.groundSpeed;
    this.set = overlayTuning(ctx.movement, { ground: { runSpeed: speed, sprintSpeed: speed } });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const able = STATES.includes(ctx.motor.snapshot.stateId);
    if (this.playing) {
      this.time += dt;
      if (!button.held || !able || this.time >= this.tuning.maxTime) this.stop();
    } else if (button.pressed && this.cooldown.ready && able && ctx.gate.allows('music')) {
      this.start(ctx);
    }
    if (this.playing) {
      this.pulse(ctx, dt);
      this.beat(ctx, dt);
    }
    this.shown.active = this.playing;
    this.shown.timer = this.playing ? this.tuning.maxTime - this.time : undefined;
    this.shown.cooldown = this.cooldown.share;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }
  statusTag(): string | null { return this.playing ? 'MUSIC' : null; }
  /** Both hands are on the guitar. */
  slotLabel(slot: AbilitySlot): string | null { return this.playing && slot !== 'd4' ? '—' : null; }

  reset(): void {
    this.stop();
    this.cooldown.start(0);
  }

  dispose(): void {}

  private start(ctx: AbilityContext): void {
    this.playing = true;
    this.time = this.pulseIn = 0;
    this.beatIn = 60 / this.tuning.bpm;
    ctx.gate.begin('music', () => this.stop());
    ctx.motor.useTuning(this.set);
    const flight = ctx.module<Flight>(FLIGHT);
    if (flight) flight.speedCap = this.tuning.airSpeed;
    ctx.events.emit('ability:used', { ability: MUSIC, variant: 'on', duration: 60 / this.tuning.bpm });
  }

  private stop(): void {
    if (!this.playing) return;
    const ctx = this.ctx;
    this.playing = false;
    this.cooldown.start(this.tuning.cooldown);
    ctx.gate.end('music');
    ctx.motor.useTuning(null);
    const flight = ctx.module<Flight>(FLIGHT);
    if (flight) flight.speedCap = null;
    ctx.events.emit('ability:used', { ability: MUSIC, variant: 'off' });
  }

  private pulse(ctx: AbilityContext, dt: number): void {
    this.pulseIn -= dt;
    if (this.pulseIn > 1e-9) return;
    const t = this.tuning;
    this.pulseIn = t.pulse;
    const radius = this.radius(ctx);
    _centre.copy(ctx.self.position).y += ctx.self.height / 2;
    ctx.combat.forEachInRadius(_centre, radius, ctx.self.id, (target) => {
      const spec = this.spec;
      spec.damage = t.damage;
      spec.fixedLaunch = NUDGE;
      spec.stun = ctx.combat.stunFor(t.stun, NUDGE);
      _dir.copy(target.position).sub(ctx.self.position).setY(0).normalize();
      _at.copy(target.position).y += target.height / 2;
      ctx.combat.dealHit(target, spec, _dir, ctx.self.id, MUSIC, _at);
      // Where their little circling notes go.
      const y = target.position.y + target.height + 0.25;
      ctx.events.emit('ability:used', {
        ability: MUSIC, variant: 'daze', x: target.position.x, y, z: target.position.z, duration: t.stun,
      });
    });
  }

  private radius(ctx: AbilityContext): number {
    return ctx.motor.snapshot.grounded ? this.tuning.groundRadius : this.tuning.airRadius;
  }

  /** Tells the view to burst its notes. */
  private beat(ctx: AbilityContext, dt: number): void {
    this.beatIn -= dt;
    if (this.beatIn > 1e-9) return;
    this.beatIn += 60 / this.tuning.bpm;
    const { x, y, z } = ctx.self.position;
    ctx.events.emit('ability:used', {
      ability: MUSIC, variant: 'beat', x, y: y + ctx.self.height / 2, z,
      radius: this.radius(ctx), charge: this.tuning.notesPerBeat,
    });
  }
}
