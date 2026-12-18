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
import { SLAM_IMPACT_ID, slamImpact, strikeImpact } from './slamImpact';
import { DIVE_STATE, SwordDiveState } from './SwordDiveState';
import { POUND_STATE, SwordPoundState, ThrownPose } from './SwordPoundState';
import { THROW_ID, ThrownSword } from './ThrownSword';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { aimYaw } from '../aiming';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { ORBS_ID, SwordCharge } from './SwordCharge';
import { createHeldSet, createSpinSet, createSwordSet } from './swordSet';
import { swordSection, type SwordTuning } from './swordTuning';
import { ascendSection, type AscendTuning } from './tuning';

export const ASCEND_ID = 'jchrist.ascend';
/** The gate entry, from entry until recovery starts. */
export const ASCEND_ACTION = 'ascend';
const _boost = new Vector3();
/** The sword's pose in each phase of the Toss. */
const POUND_VIEW = { windup: null, toss: 'hang', hang: 'hang' } as const;
const _ground = createHit();
const _origin = new Vector3();
const _aim = new Vector3();
const _chest = new Vector3();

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
  private thrown!: ThrownSword;
  private poundState!: SwordPoundState;
  private readonly blank: AbilityStatus = { label: '-', cooldown: 0, active: false };
  private dive!: SwordDiveState;
  private throwSprint = false;
  private slamStarted = false;
  private landIn = 0;
  private pendingSlam: 'slam' | 'strike' | null = null;
  private lastMotorState = '';
  private readonly poundCooldown = new Cooldown();
  private readonly poundSword = new ThrownPose();
  private readonly throwCooldown = new Cooldown();
  private readonly diveStruck = new Set<Combatant>();
  private readonly diveSpec: HitSpec = { damage: 0, baseKnockback: 8, knockbackGrowth: 4, launchAngle: 35 };
  private motorState = '';
  private slamCharge = 0;
  private slamOrbs = false;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Ascend', cooldown: 0, active: false };
  /** Tray entries for the keys the sword takes over (labels only; the moves come later). */
  private readonly throwOrSlam: AbilityStatus = { label: 'Throw', cooldown: 0, active: false, icon: JCHRIST_ICONS.sword };
  private readonly pound: AbilityStatus = { label: 'Toss', cooldown: 0, active: false, icon: JCHRIST_ICONS.sword };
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
    this.thrown = new ThrownSword(ctx, this.swordTuning);
    this.dive = new SwordDiveState(this.swordTuning, this.thrown);
    ctx.motor.registerState(this.dive);
    this.poundState = new SwordPoundState(this.swordTuning);
    ctx.motor.registerState(this.poundState);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.line.tick(dt);
    this.thrown.tick(dt);
    this.poundCooldown.tick(dt);
    this.throwCooldown.tick(dt);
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
      ctx.buttons.claim('d2'); // Water to Wine is blanked while the sword is out
      ctx.buttons.claim('d3');
      this.grounded = ctx.motor.snapshot.grounded;
      // Shift while flipping is no roll: it drives him downward instead.
      if (this.sword.spin.active && !ctx.motor.snapshot.grounded && ctx.intents.consume('dodge', 0.2)) {
        const vy = ctx.motor.snapshot.velocity.y;
        const dive = this.swordTuning.flipDownSpeed;
        if (vy > -dive) ctx.motor.addVelocity(_boost.set(0, -dive - vy, 0));
      }
      this.slamStarted = false;
      this.landIn = this.motorState === SLAM_STATE ? this.timeToGround(ctx) : 0;
      this.updateSlam(ctx, inState);
      this.updateThrow(ctx);
      this.updatePound(ctx);
      if (this.thrown.away || this.slamStarted || this.motorState === POUND_STATE || this.motorState === DIVE_STATE ||
        this.motorState === SLAM_STATE) this.sword.cancel();
      else this.sword.update(dt);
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
      // After the toss he flows straight into the charge, with no beat in the guard between.
      if (this.lastMotorState === POUND_STATE && snap.stateId === 'air') this.charge.prime();
      this.charge.tick(dt, !snap.grounded, (snap.stateId === 'air' || snap.stateId === 'airRoll') && !busy, busy);
      this.lastPose = snap.pose;
      this.lastMotorState = snap.stateId;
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
    host.setThrownSword?.(this.poundSword.away ? this.poundSword : this.thrown,
      (this.motorState === DIVE_STATE && this.dive.phase === 'windup') ||
      (this.motorState === POUND_STATE && this.poundState.phase === 'windup'));
    host.setSlamPhase?.(!this.shown.active ? null : this.motorState === SLAM_STATE ? this.slam.phase
      : this.motorState === POUND_STATE ? POUND_VIEW[this.poundState.phase] : null,
    this.motorState === SLAM_STATE && this.slam.kind === 'strike', this.landIn);
    host.setSlamLine?.(this.line, this.swordTuning.slamLineSpeed);
  }

  reset(): void {
    this.charge.reset();
    this.thrown.reset();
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
    if (slot === 'd2') return this.blank;
    if (slot === 'd1') {
      this.throwOrSlam.label = this.grounded ? 'Throw' : 'Slam';
      this.throwOrSlam.cooldown = this.grounded ? this.throwCooldown.share : 0;
      return this.throwOrSlam;
    }
    if (slot === 'secondary') this.sword.spin.label = this.grounded ? 'Spin' : 'Flip';
    return slot === 'primary' ? this.sword.chop : slot === 'secondary' ? this.sword.spin
      : slot === 'd3' ? this.poundTray() : null;
  }

  private poundTray(): Readonly<AbilityStatus> {
    this.pound.cooldown = this.poundCooldown.share;
    return this.pound;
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
    if (this.motorState === POUND_STATE) return 'TOSS';
    if (this.motorState === DIVE_STATE) return 'DIVE';
    if (this.sword.spin.active) return 'SPINNING';
    if (this.charge.orbs) return 'CHARGED';
    return this.state.rising ? 'ASCENDING' : 'HOLY SWORD';
  }

  dispose(): void {
    this.offs.forEach((off) => off());
  }

  /** 3: Toss. He throws the sword up, leaps after it and catches it at the apex: no slam of its own. */
  private updatePound(ctx: AbilityContext): void {
    const snap = ctx.motor.snapshot;
    const busy = snap.stateId === SLAM_STATE || snap.stateId === DIVE_STATE || snap.stateId === POUND_STATE;
    if (!busy && !this.thrown.away && this.poundCooldown.ready &&
      ctx.gate.isRunning('sword') && ctx.buttons.raw('d3').pressed) {
      ctx.motor.requestState(POUND_STATE);
      this.poundCooldown.start(this.swordTuning.poundCooldown);
      ctx.events.emit('ability:used', { ability: ASCEND_ID, variant: 'pound' });
    }
    this.poundState.flight(this.poundSword, snap.position);
  }

  /**
   * 1 on the ground: the Sword Throw. The whole move runs in the dive state (a heavy spear windup, the
   * throw, a crouching charge, the dive); here the sword is thrown when the state says so, and the
   * body hits are dealt. A dive that fails sends the sword home.
   */
  private updateThrow(ctx: AbilityContext): void {
    const t = this.swordTuning;
    const snap = ctx.motor.snapshot;
    const inDive = snap.stateId === DIVE_STATE;
    const free = snap.stateId !== SLAM_STATE && !inDive && ctx.gate.isRunning('sword');
    if (free && snap.grounded && !this.thrown.away && this.throwCooldown.ready && ctx.buttons.raw('d1').pressed) {
      this.throwSprint = this.lastPose === 'sprint';
      ctx.motor.requestState(DIVE_STATE);
      ctx.events.emit('ability:used', { ability: THROW_ID, variant: 'windup', duration: t.throwWindup });
    }
    if (inDive && this.dive.takeThrow()) {
      chestOf(ctx.self, _origin);
      // 1 goes straight forward along where he faces; 3 is the way up.
      _aim.set(-Math.sin(aimYaw(ctx)), 0, -Math.cos(aimYaw(ctx)));
      this.thrown.throwFrom(_origin, _aim, this.throwSprint);
      this.diveStruck.clear();
      this.throwCooldown.start(t.swordThrowCooldown);
      ctx.events.emit('ability:used', { ability: THROW_ID, variant: 'throw' });
    }
    if (inDive && this.dive.phase === 'fly') this.diveHits(ctx);
    else if (!inDive && this.thrown.phase === 'hang') this.thrown.recall(); // nobody is coming for it
  }

  /** His body hits each target in his path once. */
  private diveHits(ctx: AbilityContext): void {
    chestOf(ctx.self, _origin);
    ctx.combat.forEachInRadius(_origin, 1.1, ctx.self.id, (target) => {
      if (areAllies(ctx.self, target) || this.diveStruck.has(target)) return;
      this.diveStruck.add(target);
      this.diveSpec.damage = this.swordTuning.diveDamage;
      _aim.copy(ctx.motor.snapshot.velocity).normalize();
      chestOf(target, _chest);
      ctx.combat.dealHit(target, this.diveSpec, _aim, ctx.self.id, THROW_ID, _chest);
    });
  }

  /**
   * In the air, 1 is the Holy Slam and LMB is the strike: the same hang, dive and kneel, forward
   * at an angle. The strike also sends the slam line, and everything about it grows with the drop.
   */
  private updateSlam(ctx: AbilityContext, inAscend: boolean): void {
    const snap = ctx.motor.snapshot;
    const inSlam = snap.stateId === SLAM_STATE;
    if (snap.grounded && !inSlam) this.slammed = false;
    if (inSlam && this.slam.phase === 'hang') ctx.motor.face(aimYaw(ctx));
    if (snap.grounded) this.pendingSlam = null;
    const open = !inSlam && !this.slammed && !snap.grounded && ctx.gate.isRunning('sword');
    // Pressed while the toss or the dive still has the sword: it waits, however long that takes.
    const blocked = snap.stateId === DIVE_STATE || snap.stateId === POUND_STATE || this.thrown.away;
    if (open) {
      if (ctx.buttons.raw('primary').pressed) this.pendingSlam = 'strike';
      else if (ctx.buttons.raw('d1').pressed) this.pendingSlam = 'slam';
    }
    const kind = open && !blocked ? this.pendingSlam : null;
    const strike = kind === 'strike';
    if (kind) {
      this.pendingSlam = null;
      if (inAscend) {
        this.state.endRise();
        this.state.forceRecovery(); // the Slam ends the rise
      }
      this.slammed = this.slamStarted = true;
      this.slamCharge = this.charge.spend();
      this.slamOrbs = this.charge.consumeOrbs();
      ctx.motor.face(aimYaw(ctx));
      ctx.motor.requestState(SLAM_STATE, strike ? 'strike' : 'slam');
      ctx.events.emit('ability:used', { ability: SLAM_IMPACT_ID, variant: 'start' });
    }
    if (inSlam && this.slam.takeImpact()) {
      if (this.slam.kind === 'strike') {
        const { struck, scale } = strikeImpact(ctx, this.swordTuning, this.tuning, this.slam.impactAt, this.slam.dropHeight, this.slamOrbs);
        this.line.start(this.slam.impactAt, snap.facingYaw, struck, scale);
      } else {
        slamImpact(ctx, this.swordTuning, this.tuning, this.slam.impactAt, this.slamCharge, this.slamOrbs);
      }
    }
  }

  /** How long until the dive reaches the ground, from the height under him and his speed. */
  private timeToGround(ctx: AbilityContext): number {
    const snap = ctx.motor.snapshot;
    _origin.copy(snap.position);
    _aim.set(0, -1, 0);
    if (!ctx.physics.raycast(_origin, _aim, 400, SOLIDS, _ground)) return 99;
    return _ground.distance / Math.max(-snap.velocity.y, 4);
  }

  /** The sword's movement profile on draw, the fighter's own again on stow or respawn. */
  private useProfile(ctx: AbilityContext, on: boolean): void {
    if (on === this.profiled) return;
    this.profiled = on;
    this.setNow = on ? this.swordSet : null;
    ctx.motor.useTuning(on ? this.swordSet : null);
  }
}
