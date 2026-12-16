// Movement the elements add on their own: Air's jetpack and scooter ball.
import { Group } from 'three';
import type { ButtonState } from '../../input/actions';
import { Cooldown } from '../Cooldown';
import type { AbilityContext, AbilityModule, PresentContext } from '../types';
import { GLIDE_ID } from './air/GlideState';
import { JET_ID, JetState, type JetFuel } from './air/JetState';
import { ScooterBall } from './air/scooterBall';
import { selection } from './ElementSelection';

export class ElementMotion implements AbilityModule {
  readonly id = '4v4t4r.motion';
  readonly inputWhileControlled = false;
  readonly visual = new Group();
  private readonly fuel: JetFuel = { spent: 0 };
  private readonly ballCooldown = new Cooldown();
  private ball!: ScooterBall;
  private context!: AbilityContext;
  private off: (() => void)[] = [];
  private wasHeld = false;
  /** A held Space that will light the jet. */
  private armed = false;
  /** Seconds Space has been held since a ground jump; null once it can't flow into the jet. */
  private jumpHeldFor: number | null = null;
  private jumped = false;
  private offGround = Infinity;

  init(ctx: AbilityContext): void {
    this.context = ctx;
    const { air } = selection(ctx);
    ctx.motor.registerState(new JetState(air, this.fuel));
    this.ball = new ScooterBall(ctx, air);
    this.visual.add(this.ball.visual);
    this.off = [ctx.events.on('movement:jumped', () => this.onGroundJump())];
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, dt: number): void {
    const selected = selection(ctx);
    const { motor, intents } = ctx;
    const snap = motor.snapshot;
    const held = intents.jumpHeld;
    const pressed = held && !this.wasHeld;
    this.wasHeld = held;

    if (!this.ballCooldown.ready) {
      this.ballCooldown.tick(dt);
      if (this.ballCooldown.ready) this.say('scooterReady');
    }

    if (snap.grounded) {
      this.fuel.spent = 0;
      this.offGround = 0;
      this.jumped = this.armed = false;
    } else {
      this.offGround += dt;
    }
    if (!held) {
      this.armed = false;
      this.jumpHeldFor = null;
    } else if (!snap.grounded) {
      // A press just off a ledge is still a coyote jump.
      const coyote = !this.jumped && this.offGround <= motor.tuning.air.coyoteTime;
      if (pressed && !coyote) this.armed = true;
      if (this.jumpHeldFor !== null) {
        this.jumpHeldFor += dt;
        if (this.jumpHeldFor >= selected.air.jetDelay - 1e-9) {
          this.armed = true;
          this.jumpHeldFor = null;
        }
      }
    }

    if (selected.element !== 'air') {
      if (snap.stateId === JET_ID) motor.requestState('air', { powered: true });
      return;
    }
    const free = snap.stateId === 'air' || snap.stateId === GLIDE_ID;
    if (!this.armed || !free || snap.grounded || this.fuel.spent >= selected.air.jetFuel) return;
    // Taken here, so the air state never sees it.
    intents.consume('jump', motor.tuning.air.jumpBufferTime);
    this.armed = false;
    motor.requestState(JET_ID);
  }

  present(ctx: PresentContext, frameDt: number): void {
    this.ball.present(this.context.projectiles, ctx.alpha, frameDt);
  }

  reset(): void {
    this.fuel.spent = 0;
    this.wasHeld = this.armed = this.jumped = false;
    this.jumpHeldFor = null;
    this.offGround = Infinity;
    this.ball.reset();
  }

  dispose(): void {
    for (const off of this.off) off();
    this.ball.dispose();
  }

  /** Jumping off the scooter sends the ball on. */
  private onGroundJump(): void {
    this.jumped = true;
    this.armed = false;
    this.jumpHeldFor = 0;
    const { element, air } = selection(this.context);
    const snap = this.context.motor.snapshot; // still last tick's: what she jumped from
    if (element !== 'air' || snap.pose !== 'sprint' || !this.ballCooldown.ready) return;
    this.ball.launch();
    if (air.ballCooldown > 0) {
      this.ballCooldown.start(air.ballCooldown);
      this.say('scooterBall');
    }
  }

  private say(variant: 'scooterBall' | 'scooterReady'): void {
    this.context.events.emit('ability:used', { ability: this.id, variant });
  }
}
