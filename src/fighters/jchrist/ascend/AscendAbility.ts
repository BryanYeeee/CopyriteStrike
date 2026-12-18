// 1 raises him and draws the blade. The lift ends on its own, the blade stays until 1 again.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, PresentContext } from '../../types';
import type { PropHost } from '../propHost';
import { JCHRIST_ICONS } from '../icons';
import { Cooldown } from '../../Cooldown';
import { AscendState, ASCEND_STATE } from './AscendState';
import { HolySword } from './HolySword';
import { ascendSection, type AscendTuning } from './tuning';

export const ASCEND_ID = 'jchrist.ascend';
/** The gate entry, from entry until recovery starts. */
export const ASCEND_ACTION = 'ascend';

export class AscendAbility implements AbilityModule {
  readonly id = ASCEND_ID;
  readonly icon = JCHRIST_ICONS.ascend;
  private sword!: HolySword;
  private tuning!: AscendTuning;
  private state!: AscendState;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Ascend', cooldown: 0, active: false };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(ascendSection, { owner: ctx.def.id });
    this.sword = new HolySword(ctx, this.tuning);
    this.state = new AscendState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const inState = ctx.motor.snapshot.stateId === ASCEND_STATE;
    // The gate entry lasts while he gathers and rises, and no longer.
    if (ctx.gate.isRunning(ASCEND_ACTION) && !(inState && this.state.rising)) {
      ctx.gate.end(ASCEND_ACTION);
    }
    if (button.pressed && this.shown.active) {
      if (inState && this.state.rising) this.state.endRise();
      ctx.gate.end('sword');
      this.reset();
    } else if (button.pressed && !inState && this.cooldown.ready && ctx.gate.allows(ASCEND_ACTION)) {
      ctx.gate.begin(ASCEND_ACTION);
      ctx.gate.begin('sword');
      ctx.motor.requestState(ASCEND_STATE);
      this.cooldown.start(this.tuning.ascendCooldown);
      ctx.events.emit('ability:used', { ability: ASCEND_ID });
      this.shown.active = true;
      this.shown.label = 'Stow';
      this.shown.icon = JCHRIST_ICONS.sword;
      this.sword.equip();
    }
    if (this.shown.active) {
      // Claims survive a stow until release, so holding spin never throws a flask.
      ctx.buttons.claim('primary');
      ctx.buttons.claim('secondary');
      this.sword.update(dt);
      // A launch interrupts the attack, but the cross is still in use.
      if (!ctx.gate.isRunning('sword')) ctx.gate.begin('sword');
    }
    this.shown.cooldown = this.shown.active ? 0 : this.cooldown.share;
  }

  present({ presenter }: PresentContext): void {
    const props = (presenter as Partial<PropHost>).props;
    if (props) props.swordClock = this.sword;
  }

  reset(): void {
    if (this.shown.active) this.sword.stow();
    this.shown.active = false;
    this.shown.label = 'Ascend';
    this.shown.icon = this.icon;
    this.shown.cooldown = this.cooldown.share;
  }

  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (!this.shown.active) return null;
    return slot === 'primary' ? this.sword.chop : slot === 'secondary' ? this.sword.spin : null;
  }

  cameraScale(): number | null {
    return this.shown.active ? 1.23 : null;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    if (!this.shown.active) return null;
    if (this.sword.spin.active) return 'SPINNING';
    return this.state.rising ? 'ASCENDING' : 'HOLY SWORD';
  }

  dispose(): void {}
}
