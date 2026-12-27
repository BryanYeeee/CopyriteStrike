// Who leads, and where the partner stands. Runs before every other module.
import { Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import type { Combo } from '../combo/Combo';
import { SWAP } from '../icons';
import { swapSection, type SwapTuning } from '../tuning';
import { constrain, follow, J_BODY } from './formation';

export class Duo implements AbilityModule {
  readonly id = 'fnj.duo';
  jLeads = false;
  /** The partner's feet. */
  readonly partner = new Vector3();
  private tuning!: SwapTuning;
  private offReset!: () => void;
  private queued = false;
  private walkLeft = 0;
  private readonly state: AbilityStatus = { label: 'Be J', icon: SWAP, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(swapSection, { owner: ctx.def.id });
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (target === ctx.self.id) this.announce(ctx);
    });
  }

  get swapping(): boolean { return this.walkLeft > 0; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { motor, self } = ctx;
    this.walkLeft = Math.max(0, this.walkLeft - dt);
    if (!this.walkLeft && button.pressed) this.queued = true;
    // Let both partners finish contact before trading places.
    if (this.queued && !ctx.module<Combo>('fnj.combo')?.striking) {
      this.queued = false;
      if (motor.resizeBody(this.jLeads ? ctx.def.body : J_BODY)) {
        this.jLeads = !this.jLeads;
        this.walkLeft = this.tuning.swapTime;
        this.state.label = this.jLeads ? 'Be F' : 'Be J';
        this.announce(ctx);
      }
    }
    this.state.active = this.swapping;
    follow(self.position, self.facingYaw, this.partner);
    motor.attachPoint = constrain(ctx, this.partner) ? this.partner : null;
  }

  private announce(ctx: AbilityContext): void {
    ctx.events.emit('ability:used', { ability: 'fnj.lead', variant: this.jLeads ? 'j' : 'f', duration: this.walkLeft });
  }

  status(): AbilityStatus { return this.state; }
  statusTag(): string { return this.jLeads ? 'J LEADS' : 'F LEADS'; }
  hudForm(): string | null { return this.jLeads ? 'j' : null; }

  reset(): void {
    this.jLeads = this.queued = this.state.active = false;
    this.walkLeft = 0;
    this.state.label = 'Be J';
  }

  dispose(): void { this.offReset(); }
}
