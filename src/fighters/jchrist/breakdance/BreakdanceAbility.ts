// Hold 3: windmill on the floor and fan pages (docs/j-christ-kit.md §9).
import { Vector3 } from 'three';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { JCHRIST_ICONS } from '../icons';
import { handPoint } from '../aiming';
import { BOOK_ID, type BookAbility } from '../book/BookAbility';
import { Cooldown } from '../../Cooldown';
import { BREAKDANCE_STATE, BreakdanceState } from './BreakdanceState';
import { elevationJitter, yawJitter } from './pageJitter';
import { breakdanceSection, type BreakdanceTuning } from './tuning';

export const BREAKDANCE_ID = 'jchrist.breakdance';
/** The gate entry for the whole windmill. */
export const BREAKDANCE_ACTION = 'breakdance';
const PAGE_IVORY = 0xf5ead0;

const _from = new Vector3();
const _velocity = new Vector3();

export class BreakdanceAbility implements AbilityModule {
  readonly id = BREAKDANCE_ID;
  readonly icon = JCHRIST_ICONS.breakdance;
  private tuning!: BreakdanceTuning;
  private state!: BreakdanceState;
  private page!: ProjectileKind;
  private readonly cooldown = new Cooldown();
  private wasIn = false;
  private pageClock = 0;
  private pageIndex = 0;
  private readonly shown: AbilityStatus = { label: 'Breakdance', cooldown: 0, active: false, hold: true };

  init(ctx: AbilityContext): void {
    const t = ctx.tuning.register(breakdanceSection, { owner: ctx.def.id });
    this.tuning = t;
    this.state = new BreakdanceState(t);
    ctx.motor.registerState(this.state);
    const hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
    this.page = {
      id: 'page', straightTime: 0, splat: false, look: 'sheet', tint: PAGE_IVORY,
      get radius() { return t.pageRadius; },
      get gravity() { return t.pageGravity; },
      get lifetime() { return t.pageLifetime; },
      get hit() {
        hit.damage = t.pageDamage;
        hit.baseKnockback = t.pageBaseKnockback;
        hit.knockbackGrowth = t.pageKnockbackGrowth;
        hit.launchAngle = t.pageLaunchAngle;
        return hit;
      },
    };
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const snap = ctx.motor.snapshot;
    const inState = snap.stateId === BREAKDANCE_STATE;

    if (this.wasIn && !inState) this.finish(ctx);
    // A request that never took (the state refused) must not leave the gate held.
    if (!inState && ctx.gate.isRunning(BREAKDANCE_ACTION)) ctx.gate.end(BREAKDANCE_ACTION);

    if (inState) this.spin(ctx, button, dt);
    else if (button.held && this.canStart(ctx)) {
      ctx.gate.begin(BREAKDANCE_ACTION);
      ctx.motor.requestState(BREAKDANCE_STATE);
      this.pageClock = 0;
      this.pageIndex = 0;
      ctx.events.emit('ability:used', { ability: BREAKDANCE_ID });
    }
    this.wasIn = inState;
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = inState;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.shown.active ? 'WINDMILL' : null;
  }

  reset(): void {
    this.wasIn = false;
    this.pageClock = 0;
  }

  dispose(): void {}

  /** Waits, every tick 3 is held, until all of these are true. */
  private canStart(ctx: AbilityContext): boolean {
    const { stateId, grounded } = ctx.motor.snapshot;
    const onFloor = grounded && (stateId === 'ground' || stateId === 'slide');
    return onFloor && this.cooldown.ready && ctx.gate.allows(BREAKDANCE_ACTION);
  }

  private spin(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const t = this.tuning;
    const snap = ctx.motor.snapshot;
    const out = this.state.phase !== 'spin';
    const tooLong = t.breakdanceMaxTime > 0 && snap.timeInState >= t.breakdanceMaxTime;
    if (!out && (!button.held || tooLong)) this.state.release();
    if (this.state.phase !== 'spin' || !button.held || tooLong) return; // no more pages
    this.pageClock += dt;
    while (this.pageClock >= t.pageInterval) {
      this.pageClock -= t.pageInterval;
      this.fire(ctx, snap.facingYaw, snap.timeInState, snap.position);
    }
  }

  /** The body's spin angle is the same sum the presenter uses, so pages leave where it points. */
  private fire(ctx: AbilityContext, facingYaw: number, timeInState: number, feet: Vector3): void {
    const t = this.tuning;
    const i = this.pageIndex++;
    const spin = timeInState * t.windmillRate * Math.PI * 2;
    const yaw = facingYaw + spin + (yawJitter(i, t.pageSpread) * Math.PI) / 180;
    const lift = ((t.pageLift + elevationJitter(i, t.pageSpread)) * Math.PI) / 180;
    // From the book if it is out (it hangs there for the windmill), else from his hand.
    const book = ctx.module<BookAbility>(BOOK_ID);
    if (book?.away) _from.copy(book.entity.position);
    else handPoint(feet, facingYaw + spin, ctx.def.body.lowHeight, 'L', _from);
    const flat = Math.cos(lift) * t.pageSpeed;
    _velocity.set(-Math.sin(yaw) * flat, Math.sin(lift) * t.pageSpeed, -Math.cos(yaw) * flat);
    ctx.projectiles.spawn(this.page, _from, _velocity, ctx.self.id);
  }

  private finish(ctx: AbilityContext): void {
    ctx.gate.end(BREAKDANCE_ACTION);
    this.cooldown.start(this.tuning.breakdanceCooldown);
  }
}
