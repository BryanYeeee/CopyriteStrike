// 4 raises him and draws the blade. The lift ends on its own, the blade stays until 4 again.
// While it is drawn, 1 and 3 are the sword's (Throw or Slam, and Pound): inert until their tasks.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, PresentContext } from '../../types';
import { Vector3 } from 'three';
import type { PropHost, SwordHost } from '../propHost';
import { JCHRIST_ICONS } from '../icons';
import { Cooldown } from '../../Cooldown';
import { AscendState, ASCEND_STATE } from './AscendState';
import { HolySword } from './HolySword';
import { SlamLine } from './SlamLine';
import { SLAM_STATE, SwordSlamState } from './SwordSlamState';
import { SLAM_IMPACT_ID, slamImpact } from './slamImpact';
import { ORBS_ID, SwordCharge } from './SwordCharge';
import { createHeldSet, createSpinSet, createSwordSet } from './swordSet';
import { swordSection, type SwordTuning } from './swordTuning';
import { ascendSection, type AscendTuning } from './tuning';

export const ASCEND_ID = 'jchrist.ascend';
/** The gate entry, from entry until recovery starts. */
export const ASCEND_ACTION = 'ascend';
const _boost = new Vector3();

export class AscendAbility implements AbilityModule {
  readonly id = ASCEND_ID;
  readonly icon = JCHRIST_ICONS.ascend;
  private sword!: HolySword;
  /** The slam line runs on after a stow: it belongs to the module, not to the drawn sword. */
  line!: SlamLine;
  private tuning!: AscendTuning;
  private state!: AscendState;
  private slam!: SwordSlamState;
  /** One Holy Slam per airtime. */
  private slammed = false;
  private motorState = '';
  private slamCharge = 0;
  private slamOrbs = false;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Ascend', cooldown: 0, active: false };
  /** Tray entries for the keys the sword takes over (labels only; the moves come later). */
  private readonly throwOrSlam: AbilityStatus = { label: 'Throw', cooldown: 0, active: false, icon: JCHRIST_ICONS.sword };
  private readonly pound: AbilityStatus = { label: 'Pound', cooldown: 0, active: false, icon: JCHRIST_ICONS.sword };
  private grounded = true;
  private swordTuning!: SwordTuning;
  private swordSet!: ReturnType<typeof createSwordSet>;
  private profiled = false;
  private heldSet!: ReturnType<typeof createSwordSet>;
  private spinSet!: ReturnType<typeof createSwordSet>;
  private setNow: ReturnType<typeof createSwordSet> | null = null;
  private lastPose = 'idle';
  private offs: (() => void)[] = [];
  /** The air charge and the orbs. */
  charge!: SwordCharge;
  private motor!: AbilityContext['motor'];

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(ascendSection, { owner: ctx.def.id });
    this.swordTuning = ctx.tuning.register(swordSection, { owner: ctx.def.id });
    this.swordSet = createSwordSet(ctx.movement, this.swordTuning);
    this.heldSet = createHeldSet(this.swordSet, ctx.movement, this.swordTuning);
    this.spinSet = createSpinSet(this.swordSet, this.swordTuning, () => this.sword.spinRamp, () => this.sword.flipping);
    this.charge = new SwordCharge(this.swordTuning);
    this.motor = ctx.motor;
    this.offs = [
      ctx.events.on('movement:jumped', ({ kind }) => {
        if (!this.shown.active || (kind !== 'ground' && kind !== 'buffered' && kind !== 'coyote')) return;
        const v = ctx.motor.snapshot.velocity;
        if (this.charge.jumped(this.lastPose === 'sprint', Math.hypot(v.x, v.z), ctx.motor.tuning.ground.sprintSpeed)) {
          ctx.motor.addVelocity(_boost.set(0, this.swordTuning.swordSprintBoost, 0));
          ctx.events.emit('ability:used', { ability: ORBS_ID, variant: 'orbs' });
        }
      }),
      ctx.events.on('movement:landed', () => {
        if (this.shown.active && this.charge.landed()) ctx.events.emit('ability:used', { ability: ORBS_ID, variant: 'orbsPop' });
      }),
    ];
    this.line = new SlamLine(ctx, this.swordTuning);
    this.sword = new HolySword(ctx, this.tuning, this.swordTuning, this.line);
    this.state = new AscendState(this.tuning);
    ctx.motor.registerState(this.state);
    this.slam = new SwordSlamState(this.swordTuning);
    ctx.motor.registerState(this.slam);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.line.tick(dt);
    this.motorState = ctx.motor.snapshot.stateId;
    const inState = ctx.motor.snapshot.stateId === ASCEND_STATE;
    // The gate entry lasts while he gathers and rises, and no longer.
    if (ctx.gate.isRunning(ASCEND_ACTION) && !(inState && this.state.rising)) {
      ctx.gate.end(ASCEND_ACTION);
    }
    if (button.pressed && this.shown.active) {
      if (inState && this.state.rising) this.state.endRise();
      ctx.gate.end('sword');
      this.useProfile(ctx, false);
      this.reset();
    } else if (button.pressed && !inState && this.cooldown.ready && ctx.gate.allows(ASCEND_ACTION)) {
      ctx.gate.begin(ASCEND_ACTION);
      ctx.gate.begin('sword');
      ctx.motor.requestState(ASCEND_STATE);
      this.useProfile(ctx, true);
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
      // Surf and Breakdance come later in the module order and never see these presses.
      ctx.buttons.claim('d1');
      ctx.buttons.claim('d3');
      this.grounded = ctx.motor.snapshot.grounded;
      this.updateSlam(ctx, inState);
      this.sword.update(dt);
      if (this.profiled) {
        const wanted = this.sword.spin.active ? this.spinSet : this.sword.holding ? this.heldSet : this.swordSet;
        if (wanted !== this.setNow) {
          this.setNow = wanted;
          ctx.motor.useTuning(wanted);
        }
      }
      const snap = ctx.motor.snapshot;
      const busy = this.sword.chop.active || this.sword.spin.active;
      // Charges in plain falling or jumping only: not while rising, chopping, spinning or in a special.
      this.charge.tick(dt, !snap.grounded, snap.stateId === 'air' && !busy, busy);
      this.lastPose = snap.pose;
      // A launch interrupts the attack, but the cross is still in use.
      if (!ctx.gate.isRunning('sword')) ctx.gate.begin('sword');
    }
    this.shown.cooldown = this.shown.active ? 0 : this.cooldown.share;
  }

  present({ presenter }: PresentContext): void {
    const props = (presenter as Partial<PropHost>).props;
    if (props) props.swordClock = this.sword;
    const host = presenter as Partial<SwordHost>;
    host.setSwordCharge?.(this.shown.active && this.charge.charging, this.charge.airCharge, this.charge.orbs);
    host.setSlamPhase?.(this.shown.active && this.motorState === SLAM_STATE ? this.slam.phase : null);
    host.setSlamLine?.(this.line, this.swordTuning.slamLineSpeed);
  }

  reset(): void {
    this.charge.reset();
    this.line.reset();
    if (this.profiled) {
      this.profiled = false;
      this.motor.useTuning(null); // a respawn drops the sword's jumps with the sword
    }
    if (this.shown.active) this.sword.stow();
    this.shown.active = false;
    this.shown.label = 'Ascend';
    this.shown.icon = this.icon;
    this.shown.cooldown = this.cooldown.share;
  }

  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (!this.shown.active) return null;
    if (slot === 'd1') {
      this.throwOrSlam.label = this.grounded ? 'Throw' : 'Slam';
      return this.throwOrSlam;
    }
    return slot === 'primary' ? this.sword.chop : slot === 'secondary' ? this.sword.spin
      : slot === 'd3' ? this.pound : null;
  }

  cameraScale(): number | null {
    return this.shown.active ? 1.23 : null;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    if (!this.shown.active) return null;
    if (this.motorState === SLAM_STATE) return 'HOLY SLAM';
    if (this.sword.spin.active) return 'SPINNING';
    if (this.charge.orbs) return 'CHARGED';
    return this.state.rising ? 'ASCENDING' : 'HOLY SWORD';
  }

  dispose(): void {
    this.offs.forEach((off) => off());
  }

  /** 1 in the air: the Holy Slam. Its impact is dealt here, once the state reports it. */
  private updateSlam(ctx: AbilityContext, inAscend: boolean): void {
    const snap = ctx.motor.snapshot;
    const inSlam = snap.stateId === SLAM_STATE;
    if (snap.grounded && !inSlam) this.slammed = false;
    if (!inSlam && !this.slammed && !snap.grounded && ctx.buttons.raw('d1').pressed && ctx.gate.isRunning('sword')) {
      if (inAscend) {
        this.state.endRise();
        this.state.forceRecovery(); // the Slam ends the rise
      }
      this.slammed = true;
      this.slamCharge = this.charge.spend();
      this.slamOrbs = this.charge.consumeOrbs();
      ctx.motor.requestState(SLAM_STATE);
      ctx.events.emit('ability:used', { ability: SLAM_IMPACT_ID, variant: 'start' });
    }
    if (inSlam && this.slam.takeImpact()) {
      slamImpact(ctx, this.swordTuning, this.tuning, this.slam.impactAt, this.slamCharge, this.slamOrbs);
    }
  }

  /** The sword's movement profile on draw, the fighter's own again on stow or respawn. */
  private useProfile(ctx: AbilityContext, on: boolean): void {
    if (on === this.profiled) return;
    this.profiled = on;
    this.setNow = on ? this.swordSet : null;
    ctx.motor.useTuning(on ? this.swordSet : null);
  }
}
