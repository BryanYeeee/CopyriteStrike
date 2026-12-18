// 4: Surf Mode, a temporary movement profile over the core states (docs/characters/j-christ.md §10).
//   off ──4──▶ mounting ──▶ riding ──(time, 4 again)──▶ ending ──(landed, or grace)──▶ off
import * as THREE from 'three';
import type { HintAction, MotorApi } from '../../../movement/types';
import type { ButtonState } from '../../../input/actions';
import type {
  AbilityContext, AbilityModule, AbilityStatus, PresentContext,
} from '../../types';
import { JCHRIST_ICONS } from '../icons';
import { Cooldown } from '../../Cooldown';
import type { PropHost } from '../propHost';
import { createSurfSet } from './surfSet';
import { surfSection, type SurfTuning } from './tuning';

export const SURF_ID = 'jchrist.surf';
/** The gate action 4 asks for, and the two entries that run. */
export const SURF_ACTION = 'surf';
export const SURF_MOUNT = 'surfMount';
export const SURFING = 'surfing';

export type SurfPhase = 'off' | 'mounting' | 'riding' | 'ending';

const _pos = new THREE.Vector3();

export class SurfAbility implements AbilityModule {
  readonly id = SURF_ID;
  readonly icon = JCHRIST_ICONS.surf;
  phase: SurfPhase = 'off';
  private tuning!: SurfTuning;
  private motor!: MotorApi;
  private set!: ReturnType<typeof createSurfSet>;
  private timer = 0;
  private readonly cooldown = new Cooldown();
  private snapProps = false;
  private readonly shown: AbilityStatus = { label: 'Surf', cooldown: 0, active: false };

  /** Seconds of riding left (the whole duration while mounting). */
  get remaining(): number {
    return this.phase === 'mounting' ? this.tuning.surfDuration
      : this.phase === 'riding' ? this.timer : 0;
  }

  /** The surf profile is in force, from the end of the mount to the end of the ride. */
  get surfing(): boolean {
    return this.phase === 'riding' || this.phase === 'ending';
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(surfSection, { owner: ctx.def.id });
    this.motor = ctx.motor;
    this.set = createSurfSet(ctx.movement, this.tuning);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const t = this.tuning;
    switch (this.phase) {
      case 'off':
        if (button.pressed && this.cooldown.ready && ctx.gate.allows(SURF_ACTION)) {
          ctx.gate.begin(SURF_MOUNT);
          this.phase = 'mounting';
          this.timer = t.surfMountTime;
          ctx.events.emit('ability:used', { ability: SURF_ID, variant: 'mount' });
        }
        break;
      case 'mounting':
        this.timer -= dt;
        if (this.timer <= 0) this.mounted(ctx);
        break;
      case 'riding':
        this.timer -= dt;
        if (button.pressed || this.timer <= 0) this.startEnding(ctx);
        break;
      case 'ending':
        this.timer -= dt;
        if (ctx.motor.snapshot.grounded || this.timer <= 0) this.finish(ctx);
        break;
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.phase !== 'off';
    this.shown.timer = this.phase === 'off' ? undefined : this.remaining;
  }

  /** Riding: Ctrl is a low carve. */
  hint(action: HintAction): string | null {
    return action === 'slide' && this.surfing ? 'Carve' : null;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.phase === 'off' ? null : 'SURFING';
  }

  /** Respawn: the base profile at once, the cross on the back with no animation. */
  reset(): void {
    if (this.phase !== 'off') this.motor.useTuning(null);
    this.phase = 'off';
    this.timer = 0;
    this.snapProps = true;
  }

  /** Tells the rider where the ride is; the rider draws it. */
  present({ presenter }: PresentContext): void {
    const props = (presenter as Partial<PropHost>).props;
    if (!props) return;
    const feed = props.surfFeed;
    if (this.snapProps) {
      props.reset();
      feed.resets++;
      this.snapProps = false;
    }
    feed.phase = this.phase;
    feed.mountProgress = this.phase === 'mounting'
      ? 1 - this.timer / Math.max(this.tuning.surfMountTime, 1e-6)
      : this.phase === 'off' ? 0 : 1;
  }

  dispose(): void {}

  private mounted(ctx: AbilityContext): void {
    ctx.motor.useTuning(this.set, { refill: true });
    if (ctx.motor.snapshot.grounded && this.tuning.surfMountHop > 0) {
      ctx.motor.requestState('air');
      _pos.set(0, this.tuning.surfMountHop, 0);
      ctx.motor.addVelocity(_pos);
    }
    ctx.gate.end(SURF_MOUNT);
    ctx.gate.begin(SURFING);
    this.phase = 'riding';
    this.timer = this.tuning.surfDuration;
    ctx.events.emit('ability:used', { ability: SURF_ID, variant: 'ride' });
  }

  /** Time ran out or 4 again. Airborne, the profile stays until he lands or the grace passes. */
  private startEnding(ctx: AbilityContext): void {
    this.phase = 'ending';
    this.timer = this.tuning.surfExitGrace;
    if (ctx.motor.snapshot.grounded) this.finish(ctx);
  }

  private finish(ctx: AbilityContext): void {
    ctx.motor.useTuning(null);
    ctx.gate.end(SURFING);
    this.phase = 'off';
    this.timer = 0;
    this.cooldown.start(this.tuning.surfCooldown);
    ctx.events.emit('ability:used', { ability: SURF_ID, variant: 'dismount' });
  }
}
