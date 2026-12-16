// Movement the elements add on their own: Air's jetpack and scooter ball, Fire's hover.
import { Group, Vector3 } from 'three';
import type { ButtonState } from '../../input/actions';
import { facingDirection } from '../../movement/states/common';
import { Cooldown } from '../Cooldown';
import type { AbilityContext, AbilityModule, PresentContext } from '../types';
import { BACKFLIP_ID, BackflipState } from './air/BackflipState';
import { GLIDE_ID } from './air/GlideState';
import { JET_ID, JetState, type JetFuel } from './air/JetState';
import { ScooterBall } from './air/scooterBall';
import { selection } from './ElementSelection';
import { HOVER_ID, HoverState } from './fire/HoverState';
import type { Element } from './movementProfiles';

const recoil = new Vector3();

export class ElementMotion implements AbilityModule {
  readonly id = '4v4t4r.motion';
  readonly inputWhileControlled = false;
  readonly visual = new Group();
  private fuel!: JetFuel;
  private element: Element = 'air';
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
    const { air, fire } = selection(ctx);
    ctx.motor.registerState(new HoverState(fire));
    ctx.motor.registerState(new BackflipState());
    const chosen = selection(ctx);
    this.fuel = chosen.jet;
    ctx.motor.registerState(new JetState(air, this.fuel, () => chosen.jetFuel, () => chosen.flight));
    this.ball = new ScooterBall(ctx, air);
    this.visual.add(this.ball.visual);
    this.off = [ctx.events.on('movement:jumped', () => this.onGroundJump())];
  }

  /** Jet fuel left, under Space, while Air is up. */
  jumpMeter(): number | null {
    const chosen = selection(this.context);
    if (chosen.element !== 'air' || chosen.suspended) return null;
    return Math.max(0, Math.min(1, 1 - this.fuel.spent / chosen.jetFuel));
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
    // A switch drops whatever Space was doing for the old element.
    const switched = selected.element !== this.element;
    this.element = selected.element;
    if (switched) {
      this.armed = false;
      this.jumpHeldFor = null;
    }
    // A press just off a ledge is still a coyote jump.
    const coyote = !this.jumped && this.offGround <= motor.tuning.air.coyoteTime;
    if (!held) {
      this.armed = false;
      this.jumpHeldFor = null;
    } else if (!snap.grounded) {
      if (pressed && !coyote) this.armed = true;
      if (this.jumpHeldFor !== null) {
        this.jumpHeldFor += dt;
        if (this.jumpHeldFor >= selected.air.jetDelay - 1e-9) {
          this.armed = true;
          this.jumpHeldFor = null;
        }
      }
    }

    if (selected.element !== 'air' && snap.stateId === JET_ID) motor.requestState('air', { powered: true });
    if (selected.element !== 'fire' && snap.stateId === HOVER_ID) motor.requestState('air', { powered: true });
    if (selected.element === 'fire') this.tryHover(ctx, pressed, coyote);
    if (selected.element !== 'air') return;
    const free = snap.stateId === 'air' || snap.stateId === GLIDE_ID;
    if (!this.armed || !free || snap.grounded || this.fuel.spent >= selected.jetFuel) return;
    // Taken here, so the air state never sees it.
    intents.consume('jump', motor.tuning.air.jumpBufferTime);
    this.armed = false;
    motor.requestState(JET_ID);
  }

  /** Space held at the top of a rise, or pressed with no air jump left. */
  private tryHover(ctx: AbilityContext, pressed: boolean, coyote: boolean): void {
    const { motor, intents } = ctx;
    const snap = motor.snapshot;
    const t = selection(ctx).fire;
    if (!intents.jumpHeld || snap.grounded || snap.stateId !== 'air') return;
    // A fresh press belongs to the coyote or air jump, if there is one.
    const atOnce = pressed && !coyote && snap.airJumpsLeft === 0;
    if (!atOnce && (pressed || snap.velocity.y > t.hoverEntryVy)) return;
    intents.consume('jump', motor.tuning.air.jumpBufferTime);
    motor.requestState(HOVER_ID);
  }

  /** She is tall, so the camera sits up and back; further still while she rides the ball. */
  cameraScale(): number | null {
    const riding = this.element === 'air' && this.ballCooldown.ready
      && this.context.motor.snapshot.pose === 'sprint';
    const selected = selection(this.context);
    return riding ? selected.air.scooterCamera : selected.tuning.camera;
  }

  present(ctx: PresentContext, frameDt: number): void {
    this.ball.present(this.context.projectiles, ctx.alpha, frameDt);
  }

  reset(): void {
    this.fuel.spent = 0;
    this.element = 'air';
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
    this.backflip();
    if (air.ballCooldown > 0) {
      this.ballCooldown.start(air.ballCooldown);
      this.say('scooterBall');
    }
  }

  /** The push that sends the ball on stops her dead and throws her back. */
  private backflip(): void {
    const { motor } = this.context;
    const snap = motor.snapshot;
    recoil.copy(snap.velocity).setY(0);
    const speed = recoil.length();
    if (speed < 0.01) facingDirection(snap.facingYaw, recoil);
    else recoil.divideScalar(speed);
    recoil.multiplyScalar(-(speed + selection(this.context).air.ballRecoil));
    motor.addVelocity(recoil);
    motor.requestState(BACKFLIP_ID);
  }

  private say(variant: 'scooterBall' | 'scooterReady'): void {
    this.context.events.emit('ability:used', { ability: this.id, variant });
  }
}
