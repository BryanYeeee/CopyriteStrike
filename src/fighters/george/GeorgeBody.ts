// What George's body and movement profile are right now (docs/characters/george-pig.md §3).
// Passive. Pig form only for now: the dinosaur's resize and profile arrive with Dino Mode.
import type { Vector3 } from 'three';
import type { ButtonState } from '../../input/actions';
import type { BodyDimensions } from '../../physics/CharacterBody';
import type { MovementTuningSet } from '../../movement/tuning';
import { overlayTuning } from '../../movement/tuningOverlay';
import type { AbilityContext, AbilityModule, HintAction } from '../types';
import { dinoSection, type DinoTuning } from './dino/tuning';

export const GEORGE_BODY_ID = 'george.body';
export type GeorgeForm = 'pig' | 'dino';
export type Hand = 'L' | 'R';

/** Share of standing height, and metres to the side at pig size. Body geometry, not tuning. */
const HAND_HEIGHT = 0.65;
const HAND_SIDE = 0.3;

export class GeorgeBody implements AbilityModule {
  readonly id = GEORGE_BODY_ID;
  form: GeorgeForm = 'pig';
  /** Written by `george.patches` (the water boost). 1 when there is none. */
  waterBoost = 1;
  /** Written by the dinosaur's attacks. 1 when there is none. */
  actionScale = 1;
  /** His normal profile: the live base sections, with the speed caps scaled by `speedFactor()`. */
  pigSet!: MovementTuningSet;
  /** The dinosaur's profile (§11.3). */
  dinoSet!: MovementTuningSet;
  /** Dino Mode's section, registered here because the profile reads it. */
  dino!: DinoTuning;
  private ctx!: AbilityContext;
  private readonly dinoDims: BodyDimensions = { radius: 0, standingHeight: 0, lowHeight: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const base = ctx.movement;
    this.pigSet = overlayTuning(base, {
      ground: {
        runSpeed: () => base.ground.runSpeed * this.speedFactor(),
        sprintSpeed: () => base.ground.sprintSpeed * this.speedFactor(),
      },
    });
    const d = (this.dino = ctx.tuning.register(dinoSection, { owner: ctx.def.id }));
    this.dinoSet = overlayTuning(base, {
      ground: {
        runSpeed: () => d.dinoRunSpeed * this.speedFactor(),
        sprintSpeed: () => d.dinoSprintSpeed * this.speedFactor(),
        groundAccel: () => d.dinoAccel,
        sprintAccel: () => d.dinoAccel,
        groundTurnGrip: () => d.dinoTurnGrip,
        rotationSpeed: () => d.dinoTurnRate,
      },
      air: {
        gravity: () => d.dinoGravity,
        jumpVelocity: () => d.dinoJumpVelocity,
        maxAirJumps: () => d.dinoAirJumps,
        airControl: () => d.dinoAirControl,
      },
      slide: { slideFriction: () => d.dinoSlideFriction },
      roll: { rollSpeed: () => d.dinoRollSpeed, airRollSpeed: () => d.dinoRollSpeed },
    });
  }

  /** The dinosaur's capsule: the pig's, times `dinoScale`, read now. */
  dinoBody(): Readonly<BodyDimensions> {
    const b = this.ctx.def.body;
    const k = this.dino.dinoScale;
    this.dinoDims.radius = b.radius * k;
    this.dinoDims.standingHeight = b.standingHeight * k;
    this.dinoDims.lowHeight = b.lowHeight * k;
    return this.dinoDims;
  }

  /** Whether the dinosaur's body fits where he stands. */
  canBecomeDino(): boolean {
    return this.ctx.motor.canResizeBody(this.dinoBody());
  }

  /**
   * Swaps the capsule and the movement profile, refilling jumps and rolls (he's on the ground
   * at both swaps). False, and nothing changes, if the dinosaur doesn't fit.
   */
  setForm(form: GeorgeForm): boolean {
    if (form === this.form) return true;
    const motor = this.ctx.motor;
    if (!motor.resizeBody(form === 'dino' ? this.dinoBody() : null)) return false;
    this.form = form;
    motor.useTuning(form === 'dino' ? this.dinoSet : this.pigSet, { refill: true });
    return true;
  }

  /** Plain numbers, read live. Nothing is allocated. */
  speedFactor(): number {
    return this.waterBoost * this.actionScale;
  }

  /** The body's size against the definition's: 1 as a pig. */
  get scale(): number {
    return this.ctx.motor.body.standingHeight / this.ctx.def.body.standingHeight;
  }

  /** Height of his chest above his feet. His modules take origins from here, never `def.body`. */
  chestHeight(): number {
    return this.ctx.def.body.tetherOrigin * this.scale;
  }

  /** A fixed point beside the chest, whatever the model does. */
  handPoint(hand: Hand, out: Vector3): Vector3 {
    const { position, facingYaw } = this.ctx.motor.snapshot;
    const s = this.scale;
    const side = (hand === 'R' ? HAND_SIDE : -HAND_SIDE) * s;
    return out.set(
      position.x + Math.cos(facingYaw) * side,
      position.y + this.ctx.def.body.standingHeight * HAND_HEIGHT * s,
      position.z - Math.sin(facingYaw) * side,
    );
  }

  /** Shift is a hop for the pig on the ground and a stomp for the dinosaur. */
  hint(action: HintAction): string | null {
    if (action !== 'sprintDodge') return null;
    const state = this.ctx.motor.snapshot.stateId;
    if (state !== 'ground' && state !== 'george.hop') return null;
    return this.form === 'dino' ? 'Stomp' : 'Hop';
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, _dt: number): void {
    // A respawn swaps the motor back to the base set; put his own back.
    const wanted = this.form === 'dino' ? this.dinoSet : this.pigSet;
    if (ctx.motor.tuning !== wanted) ctx.motor.useTuning(wanted);
  }

  reset(): void {
    this.form = 'pig';
    this.waterBoost = 1;
    this.actionScale = 1;
  }

  dispose(): void {}
}
