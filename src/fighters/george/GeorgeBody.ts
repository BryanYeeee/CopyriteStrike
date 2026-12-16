// What George's body and movement profile are right now (docs/characters/george-pig.md §3).
// Passive. Pig form only for now: the dinosaur's resize and profile arrive with Dino Mode.
import type { Vector3 } from 'three';
import type { ButtonState } from '../../input/actions';
import type { MovementTuningSet } from '../../movement/tuning';
import { overlayTuning } from '../../movement/tuningOverlay';
import type { AbilityContext, AbilityModule } from '../types';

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
  private ctx!: AbilityContext;

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const base = ctx.movement;
    this.pigSet = overlayTuning(base, {
      ground: {
        runSpeed: () => base.ground.runSpeed * this.speedFactor(),
        sprintSpeed: () => base.ground.sprintSpeed * this.speedFactor(),
      },
    });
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

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, _dt: number): void {
    // A respawn swaps the motor back to the base set; put his own back.
    if (ctx.motor.tuning !== this.pigSet) ctx.motor.useTuning(this.pigSet);
  }

  reset(): void {
    this.form = 'pig';
    this.waterBoost = 1;
    this.actionScale = 1;
  }

  dispose(): void {}
}
