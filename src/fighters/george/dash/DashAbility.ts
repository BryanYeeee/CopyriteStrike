// 2: Backflip Dash (docs/characters/george-pig.md §9). A cooldown, a gate entry and a request for
// `george.dash`; the state does the moving, and this does the hitting.
import * as THREE from 'three';
import { createCombatHit } from '../../../combat/CombatWorld';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { MotorContext } from '../../../movement/types';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { GEORGE_ICONS } from '../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { DASH_STATE, DashState } from './DashState';
import { dashSection, type DashTuning } from './tuning';

export const DASH_ID = 'george.dash';
export const DASH_ACTION = 'dash';
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();

export class DashAbility implements AbilityModule {
  readonly id = DASH_ID;
  readonly icon = GEORGE_ICONS.dash;
  state!: DashState;
  private tuning!: DashTuning;
  private ctx!: AbilityContext;
  private readonly cooldown = new Cooldown();
  private readonly combatHit = createCombatHit();
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  /** Last tick's chest, for the sweep. */
  private readonly prevChest = new THREE.Vector3();
  private havePrev = false;
  private hitThisDash = false;
  private wasIn = false;
  /** The dinosaur's multipliers, written each time the state asks. */
  private readonly boost = { speed: 1, time: 1, damage: 1 };
  private readonly shown: AbilityStatus = { label: 'Dash', cooldown: 0, active: false };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(dashSection, { owner: ctx.def.id });
    this.state = new DashState(this.tuning, (motor, dir) => this.contact(motor, dir), () => this.scales());
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const inDash = ctx.motor.snapshot.stateId === DASH_STATE;
    if (inDash) {
      // The gate runs from entry to the end of the jet.
      if (this.state.phase === 'recovery') ctx.gate.end(DASH_ACTION);
    } else if (this.wasIn) {
      ctx.gate.end(DASH_ACTION);
    } else if (button.pressed && this.cooldown.ready && ctx.gate.allows(DASH_ACTION)) {
      this.begin(ctx);
    }
    this.wasIn = inDash;
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = inDash && this.state.phase !== 'recovery';
    this.shown.icon = ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form === 'dino' ? GEORGE_ICONS.dinoJet : undefined;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.shown.active && this.state.phase === 'jet' ? 'DASHING' : null;
  }

  reset(): void {
    this.havePrev = false;
    this.wasIn = false;
  }

  dispose(): void {}

  private begin(ctx: AbilityContext): void {
    this.cooldown.start(this.tuning.dashCooldown);
    ctx.gate.begin(DASH_ACTION);
    this.hitThisDash = false;
    this.havePrev = false;
    ctx.motor.requestState(DASH_STATE);
  }

  /** 1 as a pig; the dinosaur's speed, time and damage multipliers otherwise. */
  private scales(): { speed: number; time: number } {
    const body = this.ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    const d = body?.form === 'dino' ? body.dino : null;
    this.boost.speed = d ? d.dinoDashSpeedScale : 1;
    this.boost.time = d ? d.dinoDashTimeScale : 1;
    this.boost.damage = d ? d.dinoDashDamageScale : 1;
    return this.boost;
  }

  /** Sweeps a sphere from last tick's chest to this one's; the first one hit is hit once. */
  private contact(motor: MotorContext, dir: THREE.Vector3): boolean {
    const ctx = this.ctx;
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    const scale = body?.scale ?? 1;
    const t = this.tuning;
    _to.copy(motor.position).y += body?.chestHeight() ?? 1;
    _from.copy(this.havePrev ? this.prevChest : _to);
    this.prevChest.copy(_to);
    this.havePrev = true;
    if (this.hitThisDash) return false;
    if (!ctx.combat.sweep(_from, _to, t.dashHitRadius * scale, ctx.self.id, this.combatHit)) return false;
    const target = this.combatHit.combatant;
    if (!target) return false;
    this.hitThisDash = true;
    const spec = this.spec;
    spec.damage = t.dashDamage * this.boost.damage;
    spec.baseKnockback = t.dashBaseKnockback;
    spec.knockbackGrowth = t.dashKnockbackGrowth;
    spec.launchAngle = t.dashLaunchAngle;
    ctx.combat.dealHit(target, spec, dir, ctx.self.id, DASH_ID, this.combatHit.point);
    return true;
  }
}
