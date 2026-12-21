import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityStatus } from '../../types';
import { shotDirection } from '../aiming';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { waterField } from './WaterField';

const dir = new Vector3();
const from = new Vector3();

/** Water's LMB: a wave along the ground where she aims; held, a train of them. */
export class WaveMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Wave', cooldown: 0, active: false, icon: AVATAR_ICONS.water, tint: ELEMENT_TINT.water,
  };
  /** A press with this element is in progress. */
  private armed = false;
  private wait = 0;
  private sent = 0;
  /** How long this press has been held. */
  private held = 0;

  tick(_ctx: AbilityContext, dt: number): void {
    this.wait = Math.max(0, this.wait - dt);
    if (this.armed) this.held += dt;
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (button.pressed) {
      this.armed = true;
      this.sent = 0;
      this.held = 0;
    }
    this.shown.label = selection(ctx).stance === 'fire' ? 'Steam Wave' : selection(ctx).stance === 'water' ? 'Ring Wave' : 'Wave';
    const pressed = button.pressed;
    if (!button.held) this.armed = false;
    this.shown.active = this.armed;
    if ((!this.armed && !pressed) || this.wait > 1e-9 || !ctx.gate.allows('primary')) return;
    if (selection(ctx).stance === 'water') this.ring(ctx);
    else if (ctx.motor.snapshot.grounded) this.send(ctx);
    else this.lob(ctx);
  }

  cancel(): void {
    this.armed = this.shown.active = false;
  }

  reset(): void {
    this.cancel();
    this.wait = 0;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  /** Off the ground the water goes as a ball that bursts where it lands. */
  private ring(ctx: AbilityContext): void {
    if (!ctx.module<StanceAbility>(STANCE_ID)?.tide.cast(ctx)) return;
    this.sent++;
    ctx.events.emit('ability:used', { ability: '4v4t4r.primary', variant: 'wave' });
  }

  private lob(ctx: AbilityContext): void {
    const field = waterField(ctx);
    shotDirection(ctx, from, dir, this.sent % 2 === 0 ? 1 : -1);
    this.wait = field.tuning.waveInterval;
    this.sent++;
    field.lob(ctx, from, dir);
    ctx.events.emit('ability:used', { ability: '4v4t4r.primary', variant: 'waterBall' });
  }

  private send(ctx: AbilityContext): void {
    const field = waterField(ctx);
    dir.copy(ctx.aim.dir).setY(0);
    if (dir.lengthSq() < 1e-6) facingDirection(ctx.self.facingYaw, dir);
    else dir.normalize();
    ctx.motor.face(yawFromDirection(dir.x, dir.z));
    this.wait = field.tuning.waveInterval;
    const t = field.tuning;
    const grown = Math.min(1, this.held / t.waveGrowTime);
    field.waves.spawn(ctx.self.position, dir, 1 + (t.waveGrowMax - 1) * grown);
    ctx.events.emit('ability:used', {
      ability: '4v4t4r.primary', variant: this.sent++ === 0 ? 'wave' : 'waveHold', duration: this.wait,
    });
  }
}
