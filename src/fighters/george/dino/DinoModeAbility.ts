// 4: Dinosaur Mode (docs/characters/george-pig.md §11.1). The phases run in sim time:
// idle → eating → growing → dino → ending → shrinking → idle. The motor state `george.transform`
// holds him still while he is eaten, grown and shrunk.
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { GEORGE_ICONS } from '../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { TRANSFORM_STATE, TransformState } from './TransformState';

export const DINO_ID = 'george.dino';
export const DINO_ACTION = 'dino';
export type DinoPhase = 'idle' | 'eating' | 'growing' | 'dino' | 'ending' | 'shrinking';
const GROUNDED_STATES = ['ground', 'george.hop', 'slide'];
/** How long a failed growth keeps retrying before it gives up. */
const GROW_RETRY = 0.5;
const NO_ROOM_TIME = 0.6;
/** Attack gate entries that make an ending wait. */
const ATTACKS = ['dinoAttack', 'dinoRoar'];
const TINT = '#6cc24a';

export class DinoModeAbility implements AbilityModule {
  readonly id = DINO_ID;
  readonly icon = GEORGE_ICONS.dino;
  phase: DinoPhase = 'idle';
  state!: TransformState;
  private ctx!: AbilityContext;
  private readonly cooldown = new Cooldown();
  private phaseTime = 0;
  private timeLeft = 0;
  private noRoomLeft = 0;
  private growTried = false;
  private readonly shown: AbilityStatus = { label: 'Dino', cooldown: 0, active: false, tint: TINT };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.state = new TransformState();
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.noRoomLeft = Math.max(0, this.noRoomLeft - dt);
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    if (!body) return;
    this.phaseTime += dt;
    switch (this.phase) {
      case 'idle': this.idle(ctx, body, button); break;
      case 'eating': this.eating(ctx); break;
      case 'growing': this.growing(ctx, body); break;
      case 'dino': this.dino(ctx, body, button, dt); break;
      case 'ending': this.ending(ctx, body); break;
      default: this.shrinking(ctx, body);
    }
    this.refreshStatus();
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  /** The dinosaur's HUD from the growth to the shrink. */
  hudForm(): string | null {
    return this.ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form === 'dino' ? 'dino' : null;
  }

  statusTag(): string | null {
    return this.hudForm() ? 'DINO' : null;
  }

  /** The form's pull-back, plus a little more the faster he runs, so splashes don't fill the screen. */
  cameraScale(): number | null {
    const body = this.ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    if (!body) return null;
    const d = body.dino;
    const g = this.ctx.motor.tuning.ground;
    const v = this.ctx.motor.snapshot.velocity;
    const speed = Math.hypot(v.x, v.z);
    const run = Math.min(1, Math.max(0, (speed - g.runSpeed * 0.8) / Math.max(1, g.sprintSpeed - g.runSpeed * 0.8)));
    const base = body.form === 'dino' ? d.dinoCameraScale : 1;
    return base * (1 + d.runZoom * run);
  }

  reset(): void {
    this.phase = 'idle';
    this.ctx.gate.end(DINO_ACTION);
    this.ctx.events.emit('ability:used', { ability: DINO_ID, variant: 'reset' });
    // The body and profile are restored by the motor's reset and `GeorgeBody.reset`.
  }

  dispose(): void {}

  private go(phase: DinoPhase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  /** 4 held waits for the cooldown, the ground, the gate and room. */
  private idle(ctx: AbilityContext, body: GeorgeBody, button: Readonly<ButtonState>): void {
    if (!button.held || !this.cooldown.ready || body.form !== 'pig') return;
    if (!GROUNDED_STATES.includes(ctx.motor.snapshot.stateId) || !ctx.motor.snapshot.grounded) return;
    if (!ctx.gate.allows(DINO_ACTION)) return;
    if (!body.canBecomeDino()) {
      this.noRoomLeft = NO_ROOM_TIME;
      return;
    }
    ctx.gate.begin(DINO_ACTION);
    ctx.motor.requestState(TRANSFORM_STATE);
    this.growTried = false;
    this.go('eating');
    ctx.events.emit('ability:used', { ability: DINO_ID, variant: 'eat', duration: body.dino.dinoEatTime });
  }

  private eating(ctx: AbilityContext): void {
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID)!;
    this.state.amount = Math.min(1, this.phaseTime / body.dino.dinoEatTime);
    if (this.phaseTime >= body.dino.dinoEatTime) this.go('growing');
  }

  /** The body swaps at the start. If something moved in, it retries, then cancels with no cooldown. */
  private growing(ctx: AbilityContext, body: GeorgeBody): void {
    if (!this.growTried) {
      if (body.setForm('dino')) {
        this.growTried = true;
        ctx.events.emit('ability:used', { ability: DINO_ID, variant: 'grow', duration: body.dino.dinoGrowTime });
        this.phaseTime = 0;
      } else if (this.phaseTime >= GROW_RETRY) {
        this.state.release = true;
        ctx.gate.end(DINO_ACTION);
        ctx.events.emit('ability:used', { ability: DINO_ID, variant: 'cancel' });
        this.go('idle'); // no cooldown
      }
      return;
    }
    if (this.phaseTime >= body.dino.dinoGrowTime) {
      this.state.release = true;
      ctx.gate.end(DINO_ACTION);
      this.timeLeft = body.dino.dinoDuration;
      this.go('dino');
    }
  }

  private dino(ctx: AbilityContext, body: GeorgeBody, button: Readonly<ButtonState>, dt: number): void {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0 || button.pressed) {
      ctx.events.emit('ability:used', { ability: DINO_ID, variant: 'ending' });
      this.go('ending');
      this.ending(ctx, body);
    }
  }

  /** Waits for a running attack or the air, up to `dinoExitGrace`, then cancels what runs. */
  private ending(ctx: AbilityContext, body: GeorgeBody): void {
    const busy = ATTACKS.some((a) => ctx.gate.isRunning(a)) || !ctx.motor.snapshot.grounded;
    if (busy && this.phaseTime < body.dino.dinoExitGrace) return;
    for (const a of ATTACKS) ctx.gate.end(a);
    body.actionScale = 1;
    ctx.gate.begin(DINO_ACTION);
    ctx.motor.requestState(TRANSFORM_STATE);
    this.go('shrinking');
    this.growTried = false;
  }

  private shrinking(ctx: AbilityContext, body: GeorgeBody): void {
    const t = body.dino.dinoShrinkTime;
    if (!this.growTried && ctx.motor.snapshot.stateId === TRANSFORM_STATE) {
      body.setForm('pig'); // the pig capsule is inside the dinosaur's, so it always fits
      this.growTried = true;
      this.phaseTime = 0;
      ctx.events.emit('ability:used', { ability: DINO_ID, variant: 'shrink', duration: t });
    }
    if (this.growTried && this.phaseTime >= t) {
      this.state.release = true;
      ctx.gate.end(DINO_ACTION);
      this.cooldown.start(body.dino.dinoCooldown);
      this.go('idle');
    } else if (!this.growTried && this.phaseTime > 1) {
      // The transform state never took over (something forced another): shrink anyway.
      body.setForm('pig');
      this.growTried = true;
    }
  }

  private refreshStatus(): void {
    const s = this.shown;
    s.cooldown = this.cooldown.share;
    s.active = this.phase !== 'idle';
    s.timer = this.phase === 'dino' ? Math.max(0, this.timeLeft) : undefined;
    s.label = this.noRoomLeft > 0 ? 'No room' : 'Dino';
  }
}
