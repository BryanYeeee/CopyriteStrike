// Who leads, and where the partner stands. Runs before every other module.
import { MathUtils, Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityModule, AbilityStatus, LiveHudTheme } from '../../types';
import type { Combo } from '../combo/Combo';
import type { Forms } from '../forms/Forms';
import type { HeavyMove } from '../heavy/HeavyMove';
import { THEMES } from '../hud';
import { SWAP } from '../icons';
import type { LaunchTuning } from '../launch/tuning';
import type { Special } from '../special/Special';
import { formationSection, swapSection, type FormationTuning, type SwapTuning } from '../tuning';
import { LAUNCH } from '../launch/LaunchState';
import { J_BODY, laneYaw, sideOf } from './formation';
import { PartnerBody } from './PartnerBody';
import { VAULT } from './VaultState';

const SWAP_STATES = ['ground', 'air', 'slide', VAULT, LAUNCH];
const ROLLS = ['roll', 'airRoll'];
const REFUSED_TIME = 0.6;
/** How far toward the old leader a bigger body may shift to clear a wall (m). */
const NUDGE = 0.12;
/** A capsule at rest floats this far above the floor (m); lower, the fit test can graze it. */
const REST_GAP = 0.02;
const _from = new Vector3();
const _to = new Vector3();

export class Duo implements AbilityModule {
  readonly id = 'fnj.duo';
  jLeads = false;
  readonly partner = new PartnerBody();
  private formation!: FormationTuning;
  private swap!: SwapTuning;
  private offReset!: () => void;
  private queued = false;
  /** In the Suit there is no partner, and no one to swap with. */
  private merged = false;
  /** J is off in Blue Form: the form has its own camera distance. */
  private leaderAway = false;
  /** The launch looks over J's head (m). */
  private giant: Readonly<LaunchTuning> | null = null;
  private turning = 0;
  private refused = 0;
  private readonly drop = (): void => { this.queued = false; };
  private readonly shift = { shoulder: 0, up: 0, centred: true };
  private readonly state: AbilityStatus = { label: 'Be J', icon: SWAP, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.formation = ctx.tuning.register(formationSection, { owner: ctx.def.id });
    this.swap = ctx.tuning.register(swapSection, { owner: ctx.def.id });
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (target === ctx.self.id) this.announce(ctx, 0);
    });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { motor, self } = ctx;
    const combo = ctx.module<Combo>('fnj.combo');
    this.turning = Math.max(0, this.turning - dt);
    this.refused = Math.max(0, this.refused - dt);
    const forms = ctx.module<Forms>('fnj.forms');
    this.merged = !!forms?.merged;
    this.leaderAway = !!forms?.blue.busy;
    const launch = ctx.module<Special>('fnj.special')?.launch;
    this.giant = launch?.view ?? null;
    if (forms?.busy || launch?.loading) this.queued = false;
    else if (button.pressed) {
      this.queued = true;
      // Being launched drops the press.
      ctx.gate.begin('swap', this.drop);
    }
    if (this.merged) {
      this.partner.reset();
      motor.attachPoint = null;
      return;
    }
    const { stateId } = motor.snapshot;
    // A roll is waited out.
    if (!SWAP_STATES.includes(stateId) && !ROLLS.includes(stateId)) this.queued = false;
    let yaw = self.facingYaw;
    if (this.queued && (launch?.flying || ctx.gate.allows('swap')) && !combo?.contactPending && !ctx.module<HeavyMove>('fnj.heavy')?.holdsLead) {
      this.queued = false;
      yaw = this.trade(ctx, yaw, !!launch?.flying);
    }
    if (!this.queued) ctx.gate.end('swap');
    const body = this.jLeads ? ctx.def.body : J_BODY;
    // On the launch's path, that says where both of them are. While J is away, F stays put.
    if (!launch?.busy && !forms?.blue.busy) this.partner.update(ctx, yaw, sideOf(this.jLeads), body.radius, !!combo?.attacking,
      !!ctx.module<Special>('fnj.special')?.parallel, this.formation, dt);
    motor.attachPoint = this.partner.position;
    this.state.active = this.turning > 0;
    this.state.label = this.refused ? 'No room' : this.jLeads ? 'Be F' : 'Be J';
  }

  /**
   * The motor moves into the partner's body, where it stands. `straight`: both face the same way.
   * Returns the leader's yaw.
   */
  private trade(ctx: AbilityContext, yaw: number, straight: boolean): number {
    const { motor, self, intents } = ctx;
    const side = sideOf(this.jLeads);
    const lane = straight ? 0 : MathUtils.degToRad(this.formation.laneAngle);
    const dims = this.jLeads ? ctx.def.body : J_BODY;
    _from.copy(self.position);
    // A capsule on a slope touches it uphill of its feet, so it rests a little higher.
    _to.copy(this.partner.position);
    _to.y += REST_GAP + dims.radius * (1 / Math.max(0.5, this.partner.groundY) - 1);
    motor.teleport(_to, true);
    let fits = motor.resizeBody(dims);
    if (!fits) {
      const gap = Math.hypot(_from.x - _to.x, _from.z - _to.z);
      if (gap > 0) _to.lerp(_from, Math.min(1, NUDGE / gap));
      motor.teleport(_to, true);
      fits = motor.resizeBody(dims);
    }
    if (!fits) {
      motor.teleport(_from, true);
      this.refused = REFUSED_TIME;
      return yaw;
    }
    this.jLeads = !this.jLeads;
    this.partner.place(_from, yaw);
    const next = laneYaw(yaw, side, lane);
    motor.face(next);
    const look = intents.cameraForward;
    if (!straight) ctx.events.emit('camera:lookTurn', {
      yaw: laneYaw(yawFromDirection(look.x, look.z), side, lane),
      pitch: Math.asin(MathUtils.clamp(look.y, -1, 1)), delay: 0, time: this.swap.turnTime,
    });
    this.turning = this.swap.turnTime;
    this.announce(ctx, this.swap.turnTime);
    return next;
  }

  /** `duration` 0 is a reset, not a swap. */
  private announce(ctx: AbilityContext, duration: number): void {
    ctx.events.emit('ability:used', { ability: 'fnj.lead', variant: this.jLeads ? 'j' : 'f', duration });
  }

  /** The formation's own numbers, for whoever puts them back in it. */
  get slots(): Readonly<FormationTuning> { return this.formation; }

  status(): AbilityStatus { return this.state; }
  /** Blue Form has its own. */
  hudForm(): string | null { return this.jLeads && !this.leaderAway ? 'j' : null; }
  hudTheme(): LiveHudTheme { return THEMES[this.merged ? 'suit' : this.leaderAway ? 'blue' : this.jLeads ? 'j' : 'f']; }

  cameraScale(): number | null {
    return this.merged || this.leaderAway ? null : this.giant?.aimPull ?? this.formation.cameraScale;
  }

  /** Turn about the one you control, not the empty space beside them. */
  cameraShift(): Readonly<{ shoulder: number; up: number; centred: boolean }> {
    // Over a giant's shoulder, past whatever he holds.
    this.shift.centred = !this.giant;
    this.shift.shoulder = this.giant?.aimSide ?? 0;
    this.shift.up = (this.giant?.aimLift ?? 0) + (this.jLeads ? this.formation.jLift : 0);
    return this.shift;
  }

  reset(): void {
    this.jLeads = this.queued = this.merged = this.leaderAway = this.state.active = false;
    this.turning = this.refused = 0;
    this.giant = null;
    this.partner.reset();
    this.state.label = 'Be J';
  }

  dispose(): void { this.offReset(); }
}
