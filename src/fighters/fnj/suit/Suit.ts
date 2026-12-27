// 4 as F: he dives into J and wears him as a huge muscle suit (docs/characters/f-and-j.md §12).
// off → entering (held still; the body grows part-way through) → on → off.
import { lerp } from '../../../core/math';
import type { ButtonState } from '../../../input/actions';
import { overlayTuning } from '../../../movement/tuningOverlay';
import type { MovementTuningSet } from '../../../movement/tuning';
import type { BodyDimensions } from '../../../physics/CharacterBody';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext } from '../../types';
import { HOLD } from '../duo/HoldState';
import type { Special } from '../special/Special';
import { ELBOW } from './ElbowState';
import { SuitMoves } from './SuitMoves';
import { suitSection, type SuitTuning } from './tuning';

/** Share of the transformation at which J has swallowed him and the body grows. */
export const GROW_AT = 0.56;
/** Something may have moved in since: it tries this much longer, then gives up (s). */
const GROW_RETRY = 0.5;
const NO_ROOM_TIME = 0.6;
/** Out of time, he finishes what he is doing, up to this long (s). */
const GRACE = 2.5;
const ENTER_STATES: readonly string[] = ['ground', 'slide'];

export class Suit {
  phase: 'off' | 'entering' | 'on' = 'off';
  /** The body is the big one. */
  grown = false;
  timeLeft = 0;
  tuning!: SuitTuning;
  readonly cooldown = new Cooldown();
  readonly moves = new SuitMoves();
  private offJump!: () => void;
  private profile!: MovementTuningSet;
  private time = 0;
  private refused = 0;
  private stride = 0;
  private readonly dims: BodyDimensions = { radius: 0, standingHeight: 0, lowHeight: 0 };
  private ctx!: AbilityContext;

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const t = this.tuning = ctx.tuning.register(suitSection, { owner: ctx.def.id });
    this.profile = overlayTuning(ctx.movement, {
      ground: {
        runSpeed: () => t.runSpeed * this.moves.pace,
        sprintSpeed: () => t.sprintSpeed * this.moves.pace,
        groundAccel: () => t.accel,
        sprintAccel: () => t.accel,
        groundTurnGrip: () => t.turnGrip,
      },
      air: { gravity: () => (this.moves.climbing(t) ? 0 : t.gravity), jumpVelocity: () => t.jumpVelocity, maxAirJumps: () => 0 },
      roll: { maxAirRolls: () => 0 },
    });
    this.offJump = this.moves.init(ctx, t);
  }

  get noRoom(): boolean { return this.refused > 0; }

  update(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.refused = Math.max(0, this.refused - dt);
    if (this.phase === 'off') this.tryEnter(ctx, button);
    else if (this.phase === 'entering') this.enter(ctx, dt);
    else this.wear(ctx, button, dt);
  }

  private body(): BodyDimensions {
    const { dims, tuning } = this;
    dims.radius = tuning.radius;
    dims.standingHeight = tuning.height;
    dims.lowHeight = tuning.height * 0.62;
    return dims;
  }

  /** Holding 4 waits for the ground, the cooldown and room. */
  private tryEnter(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    const { snapshot } = ctx.motor;
    if (!button.held || !this.cooldown.ready || !snapshot.grounded || !ENTER_STATES.includes(snapshot.stateId)) return;
    if (!ctx.gate.allows('forms')) return;
    if (!ctx.motor.canResizeBody(this.body())) {
      this.refused = NO_ROOM_TIME;
      return;
    }
    ctx.gate.begin('forms', this.dropped);
    ctx.motor.requestState(HOLD);
    this.phase = 'entering';
    this.time = 0;
    this.announce('enter', this.tuning.enterTime);
  }

  private enter(ctx: AbilityContext, dt: number): void {
    const { enterTime } = this.tuning;
    this.time += dt;
    if (!this.grown && this.time >= GROW_AT * enterTime - 1e-9) {
      if (ctx.motor.resizeBody(this.body())) {
        this.grown = true;
        this.time = GROW_AT * enterTime;
        ctx.motor.useTuning(this.profile, { refill: true });
        this.announce('grow', enterTime - this.time);
      } else if (this.time >= GROW_AT * enterTime + GROW_RETRY) {
        this.refused = NO_ROOM_TIME;
        this.abandon();
      }
      return;
    }
    if (this.grown && this.time >= enterTime - 1e-9) this.begin();
  }

  private begin(): void {
    this.phase = 'on';
    this.timeLeft = this.tuning.suitTime;
    this.stride = 0;
    this.moves.reset();
    this.release();
  }

  private release(): void {
    this.ctx.module<Special>('fnj.special')!.hold.release = true;
  }

  private wear(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    // Being launched clears the gate, but the Suit lasts through it.
    if (!ctx.gate.isRunning('forms')) ctx.gate.begin('forms', this.dropped);
    if (ctx.motor.tuning !== this.profile) ctx.motor.useTuning(this.profile);
    ctx.intents.consumeSprintPress(); // no rolls
    this.timeLeft -= dt;
    const over = this.timeLeft <= 0;
    if (button.pressed || (over && (!this.moves.busy(ctx) || this.timeLeft < -GRACE))) {
      this.pop(ctx);
      return;
    }
    this.moves.update(ctx, this.tuning, over, dt);
    this.footfalls(ctx, dt);
  }

  private footfalls(ctx: AbilityContext, dt: number): void {
    const { snapshot } = ctx.motor;
    if (snapshot.stateId !== 'ground') return;
    const t = this.tuning;
    const speed = Math.hypot(snapshot.velocity.x, snapshot.velocity.z);
    const share = Math.min(1, speed / Math.max(1, t.sprintSpeed));
    this.stride += speed * dt / lerp(t.stepLength, t.sprintStep, share);
    if (this.stride < 1) return;
    this.stride -= 1;
    const { x, y, z } = snapshot.position;
    ctx.events.emit('ability:used', { ability: 'fnj.step', x, y, z, charge: share });
    ctx.events.emit('camera:shake', { damage: speed * t.stepShake });
  }

  /** It bursts, and the two of them are back. The small body always fits inside the big one. */
  private pop(ctx: AbilityContext): void {
    this.phase = 'off';
    this.grown = false;
    this.moves.reset();
    ctx.motor.attachPoint = null;
    if (ctx.motor.snapshot.stateId === ELBOW) ctx.motor.requestState('air');
    ctx.motor.resizeBody(null);
    ctx.motor.useTuning(null, { refill: true });
    ctx.gate.end('forms');
    this.cooldown.start(this.tuning.cooldown);
    this.announce('pop');
  }

  /** Never got in: no cooldown. */
  private abandon(): void {
    this.phase = 'off';
    this.release();
    this.ctx.gate.end('forms');
    this.announce('cancel');
  }

  private readonly dropped = (): void => {
    if (this.phase === 'on') this.moves.stop(this.ctx);
    if (this.phase !== 'entering') return;
    if (this.grown) this.begin();
    else this.abandon();
  };

  private announce(variant: string, duration?: number): void {
    const { x, y, z } = this.ctx.self.position;
    this.ctx.events.emit('ability:used', { ability: 'fnj.suit', variant, duration, x, y, z });
  }

  /** The motor's own reset restores the body and the profile. */
  reset(): void {
    this.phase = 'off';
    this.grown = false;
    this.refused = 0;
    this.moves.reset();
  }

  dispose(): void { this.offJump(); }
}
