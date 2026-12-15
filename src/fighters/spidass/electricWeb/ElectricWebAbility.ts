// 1: an instant bolt along the crosshair that stuns (docs/spidass-kit.md §6).
import { Vector3 } from 'three';
import { chestOf } from '../../../combat/hitTests';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { LightningBeam } from '../../../vfx/LightningBeam';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { faceAim, shotYaw, towardAim } from '../aiming';
import { isBusy } from '../busy';
import { Cooldown } from '../cooldown';
import { handPoint } from '../hands';
import { electricWebSection, type ElectricWebTuning } from './tuning';

export const ELECTRIC_ID = 'spidass.electricWeb';

/** How long the body stays turned to the shot (s). */
const FACE_TIME = 0.3;
const _from = new Vector3();
const _dir = new Vector3();
const _end = new Vector3();

export class ElectricWebAbility implements AbilityModule {
  readonly id = ELECTRIC_ID;
  private tuning!: ElectricWebTuning;
  private beam!: LightningBeam;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Zap', cooldown: 0, active: false };
  private facing = 0;
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, effect: 'electric',
  };

  get visual() {
    return this.beam.mesh;
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(electricWebSection, { owner: ctx.def.id });
    this.beam = new LightningBeam(ctx.vfx);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.facing = Math.max(0, this.facing - dt);
    if (button.pressed && this.cooldown.ready && !isBusy(ctx.motor.snapshot.stateId)) {
      this.fire(ctx);
    }
    if (this.facing > 0) faceAim(ctx);
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.facing > 0;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  present({ presenter }: PresentContext, frameDt: number): void {
    if (this.beam.mesh.visible) this.beam.update(presenter.getSocket('handR', _from), frameDt);
  }

  dispose(): void {
    this.beam.dispose();
  }

  private fire(ctx: AbilityContext): void {
    const t = this.tuning;
    this.cooldown.start(t.cooldown);
    this.facing = FACE_TIME;
    const { position } = ctx.motor.snapshot;
    handPoint(position, shotYaw(ctx), ctx.def.body.standingHeight, 'R', _from);
    towardAim(ctx, _from, _dir);
    const { target } = ctx.aim;
    if (target && chestOf(target, _end).distanceTo(_from) <= t.electricRange) {
      this.hit.damage = t.electricDamage;
      this.hit.baseKnockback = t.electricBaseKnockback;
      this.hit.knockbackGrowth = t.electricKnockbackGrowth;
      this.hit.launchAngle = t.electricLaunchAngle;
      this.hit.stun = t.electricStun;
      ctx.combat.dealHit(target, this.hit, _dir, ctx.def.id, ELECTRIC_ID, _end);
    } else {
      const reach = Math.min(t.electricRange, ctx.aim.point.distanceTo(_from));
      _end.copy(_from).addScaledVector(_dir, reach);
    }
    this.beam.strike(_end);
    const { x, y, z } = _end;
    ctx.events.emit('ability:used', { ability: ELECTRIC_ID, hand: 'R', x, y, z });
  }
}
