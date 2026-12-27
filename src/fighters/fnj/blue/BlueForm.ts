// 4 as J: he leaves F and goes wild in the air (docs/characters/f-and-j.md §14).
// off → on → home (straight back to F's side) → off.
import { MathUtils } from 'three';
import type { ButtonState } from '../../../input/actions';
import type { BodyDimensions } from '../../../physics/CharacterBody';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilitySlot, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Duo } from '../duo/Duo';
import { J_BODY, laneYaw, slot } from '../duo/formation';
import { Arms } from './Arms';
import { BLUE_FLIGHT, BlueFlightState } from './BlueFlight';
import { Flurry } from './Flurry';
import { Guard } from './Guard';
import { blueSection, type BlueTuning } from './tuning';

const NO_ROOM_TIME = 0.6;
/** No nearer to F for this long (s), and he is simply there. */
const LOST_TIME = 1.5;
/** As near as this is there (m). */
const THERE = 0.12;
/** Clear of the floor, so the way home doesn't scrape along it (m). */
const LIFT = 0.03;
/** An old press of these does nothing once he is back (s). */
const RECENT = 0.5;

export class BlueForm {
  phase: 'off' | 'on' | 'home' = 'off';
  timeLeft = 0;
  tuning!: BlueTuning;
  readonly cooldown = new Cooldown();
  readonly guard = new Guard();
  readonly arms = new Arms();
  readonly flurry = new Flurry();
  private state!: BlueFlightState;
  private refused = 0;
  private nearest = Infinity;
  private lost = 0;
  private readonly dims: BodyDimensions = { radius: 0, standingHeight: 0, lowHeight: 0 };
  private ctx!: AbilityContext;

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(blueSection, { owner: ctx.def.id });
    this.state = new BlueFlightState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  get busy(): boolean { return this.phase !== 'off'; }
  /** F fights by himself. */
  get away(): boolean { return this.phase === 'on'; }
  get noRoom(): boolean { return this.refused > 0; }

  update(ctx: AbilityContext, duo: Duo, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    if (!this.busy) this.arms.cooldown.tick(dt);
    this.refused = Math.max(0, this.refused - dt);
    if (!this.busy) {
      if (button.pressed) this.tryEnter(ctx, duo);
      return;
    }
    // Being launched clears the gate, but the form lasts through it.
    if (!ctx.gate.isRunning('forms')) ctx.gate.begin('forms', this.dropped);
    ctx.intents.consumeSprintPress();
    ctx.intents.consume('jump', RECENT);
    ctx.intents.consume('slide', RECENT);
    if (ATTACK_STATES.includes(ctx.motor.snapshot.stateId)) ctx.motor.requestState(BLUE_FLIGHT);
    this.guard.update(ctx, duo.partner, dt);
    if (this.phase === 'on') {
      this.timeLeft -= dt;
      // Launched, he can do nothing until he has himself back.
      const able = ctx.motor.snapshot.stateId === BLUE_FLIGHT;
      this.arms.update(ctx, this.tuning, able && ctx.buttons.get('secondary').held, dt);
      this.flurry.update(ctx, this.tuning, this.arms, able && ctx.buttons.get('primary').held, dt);
      if (button.pressed || this.timeLeft <= 1e-9) this.turnHome();
    }
    if (this.phase === 'home') this.home(ctx, duo, dt);
  }

  private tryEnter(ctx: AbilityContext, duo: Duo): void {
    if (!duo.jLeads || !this.cooldown.ready || !ctx.gate.allows('forms') || !ATTACK_STATES.includes(ctx.motor.snapshot.stateId)) return;
    const { dims, tuning: t } = this;
    dims.radius = J_BODY.radius;
    dims.standingHeight = dims.lowHeight = t.flyHeight;
    if (!ctx.motor.resizeBody(dims)) {
      this.refused = NO_ROOM_TIME;
      return;
    }
    ctx.gate.begin('forms', this.dropped);
    this.phase = 'on';
    this.timeLeft = t.blueTime;
    this.state.homing = false;
    this.guard.start(duo.partner);
    ctx.motor.requestState(BLUE_FLIGHT);
    this.announce('enter', t.size);
  }

  private turnHome(): void {
    this.arms.drop(this.ctx, this.tuning);
    this.flurry.reset();
    this.phase = 'home';
    this.state.homing = true;
    this.nearest = Infinity;
    this.lost = 0;
    this.announce('home');
  }

  /** To the slot on F's right, wherever he stands. */
  private home(ctx: AbilityContext, duo: Duo, dt: number): void {
    const { guard, state } = this;
    const { spacing, laneAngle } = duo.slots;
    const lane = MathUtils.degToRad(laneAngle);
    slot(guard.feet, guard.yaw, 1, spacing, lane, state.target).y += LIFT;
    const far = ctx.self.position.distanceTo(state.target);
    this.lost = far < this.nearest - 0.25 * this.tuning.returnSpeed * dt ? 0 : this.lost + dt;
    this.nearest = Math.min(this.nearest, far);
    if (far > THERE && this.lost < LOST_TIME) return;
    const { motor } = ctx;
    // Something in his slot: F's own place always has room.
    motor.teleport(state.target);
    if (!motor.resizeBody(J_BODY)) {
      motor.teleport(guard.feet);
      motor.resizeBody(J_BODY);
    }
    motor.face(laneYaw(guard.yaw, 1, lane));
    state.release = true;
    this.phase = 'off';
    ctx.gate.end('forms');
    this.cooldown.start(this.tuning.cooldown);
    this.announce('back');
  }

  /** What LMB and RMB do. */
  status(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (this.phase !== 'on') return null;
    return slot === 'primary' ? this.flurry.state : slot === 'secondary' ? this.arms.state : null;
  }

  /** Launched: whoever he holds goes free, and it takes a new press to grab again. */
  private readonly dropped = (): void => {
    this.ctx.buttons.claim('secondary');
    this.arms.drop(this.ctx, this.tuning);
  };

  private announce(variant: string, radius?: number): void {
    const { x, y, z } = this.ctx.self.position;
    this.ctx.events.emit('ability:used', { ability: 'fnj.blue', variant, x, y, z, radius });
  }

  /** The motor's own reset restores the body and the state. */
  reset(): void {
    this.phase = 'off';
    this.refused = 0;
    this.arms.reset();
    this.arms.cooldown.start(0);
    this.flurry.reset();
  }
}
