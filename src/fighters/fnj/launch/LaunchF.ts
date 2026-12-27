// 3 as J: he loads F like an arrow, fires him where the crosshair points, and flies after him (§13).
// off → load → aim → swing → fly → stuck → off; aimed up, fly → coast → drift → fold → off.
import { MathUtils, Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import { overlayTuning } from '../../../movement/tuningOverlay';
import type { MovementTuningSet } from '../../../movement/tuning';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext } from '../../types';
import type { Duo } from '../duo/Duo';
import { F_BODY, J_BODY, SIZE } from '../duo/formation';
import { Drift } from './Drift';
import { LaunchHits } from './LaunchHits';
import { LaunchPath } from './launchPath';
import { LAUNCH, LaunchState } from './LaunchState';
import { carry, swingAt } from './swing';
import { launchSection, type LaunchTuning } from './tuning';

/** F's sword's tip past his middle (m). */
export const TIP = 1.6 * SIZE;
/** The tip's own width: thin, so he lands on the crosshair even at a shallow angle (m). */
const POINT = 0.2;
/** J pulls up this far behind him (m). */
const STOP = 1.5 * SIZE;
const HALF_F = F_BODY.standingHeight / 2;
const HALF_J = J_BODY.standingHeight / 2;
/** He never aims steeper than this into the floor (rad). */
const STEEPEST = -1.05;
/** Nearer than this, the crosshair's spot says little about which way he means (m). */
const NEAR = 1.5;
/** The leader is this far (m) from their place for this long (s): the way is blocked. */
const SHORT = 0.5;
const SHORT_TIME = 0.2;
/** A press this fresh counts (s). */
const RECENT = 0.5;
/** Going down at least this steeply (of 1), he is on his way to a floor, unless it takes this long (s). */
const DOWNWARD = -0.03;
const LONGEST = 4;
const DOWN = new Vector3(0, -1, 0);
const _to = new Vector3();
const _feet = new Vector3();
const _from = new Vector3();
const _way = new Vector3();
const _hit = createHit();

export type LaunchPhase = 'off' | 'load' | 'aim' | 'swing' | 'fly' | 'stuck' | 'coast' | 'drift' | 'fold';

export class LaunchF {
  phase: LaunchPhase = 'off';
  readonly path = new LaunchPath();
  readonly state = new LaunchState();
  readonly cooldown = new Cooldown();
  /** The middles of both, and which way F points. */
  readonly f = new Vector3();
  readonly j = new Vector3();
  readonly dir = new Vector3(0, 0, -1);
  private readonly hits = new LaunchHits();
  private readonly drift = new Drift();
  /** Which way both face. */
  private yaw = 0;
  private readonly fromF = new Vector3();
  private tuning!: LaunchTuning;
  private profile!: MovementTuningSet;
  private wanted = false;
  private armed = false;
  private time = 0;
  /** How far along the path J is. */
  private trail = 0;
  private blocked = 0;
  /** Aimed up on purpose: it ends under the parasol. */
  private skyward = false;

  init(ctx: AbilityContext): void {
    const t = this.tuning = ctx.tuning.register(launchSection, { owner: ctx.def.id });
    ctx.motor.registerState(this.state);
    this.profile = overlayTuning(ctx.movement, {
      ground: { runSpeed: () => t.aimSpeed, sprintSpeed: () => t.aimSpeed },
      air: { maxAirJumps: () => 0 },
      roll: { maxAirRolls: () => 0 },
    });
  }

  get busy(): boolean { return this.phase !== 'off'; }
  /** J has F in his grip. */
  get loading(): boolean { return this.phase === 'load' || this.phase === 'aim' || this.phase === 'swing'; }
  /** Where the view belongs while J is a giant. */
  get view(): Readonly<LaunchTuning> | null { return this.loading ? this.tuning : null; }
  /** Both are on the path: 1 may swap them. */
  get flying(): boolean { return this.busy && !this.loading; }

  /** F hangs under J: his sword works, if he leads. */
  get drifting(): boolean { return this.phase === 'drift'; }

  /** `free`: nothing else stops J from starting. */
  update(ctx: AbilityContext, duo: Duo, button: Readonly<ButtonState>, free: boolean, dt: number): void {
    this.cooldown.tick(dt);
    if (!this.busy) {
      // Pressed in the air, he loads as they land.
      if (button.pressed) this.wanted = true;
      if (!button.held || !duo.jLeads) this.wanted = false;
      if (this.wanted && free && this.cooldown.ready && ctx.motor.snapshot.grounded) this.begin(ctx, duo);
      if (!this.busy) return;
    } else if (this.loading) this.load(ctx, button, dt);
    else this.fly(ctx, duo, dt);
    if (this.busy) this.place(ctx, duo);
  }

  private begin(ctx: AbilityContext, duo: Duo): void {
    this.wanted = this.armed = false;
    this.phase = 'load';
    this.time = 0;
    ctx.gate.begin('special', () => this.drop(ctx)); // first: it cancels the combo, and its poses
    ctx.motor.useTuning(this.profile);
    this.fromF.copy(duo.partner.position).y += HALF_F;
    this.announce(ctx, 'load', this.tuning.loadTime, this.tuning.growth);
    this.aim(ctx);
  }

  private load(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { tuning: t } = this;
    const { buttons, intents } = ctx;
    const fire = buttons.raw('primary').pressed, down = buttons.raw('secondary').pressed || button.pressed;
    buttons.claim('primary');
    buttons.claim('secondary');
    // No jumping, sliding or rolling with someone in his grip.
    intents.consumeSprintPress();
    intents.consume('jump', RECENT);
    intents.consume('slide', RECENT);
    if (fire) this.armed = true;
    this.time += dt;
    this.aim(ctx);
    if (this.phase === 'load') {
      if (this.time < t.loadTime - 1e-9) return;
      this.phase = 'aim';
      this.time = 0;
    }
    if (this.phase === 'aim') {
      if (this.armed) {
        this.phase = 'swing';
        this.time = 0;
        this.announce(ctx, 'swing', t.swingTime);
      } else if (down || this.time >= t.aimTime) this.letDown(ctx);
      else return;
    }
    if (this.phase === 'swing' && this.time >= t.swingTime - 1e-9) this.fire(ctx);
  }

  /** Held out to J's side, then slung round; where he lets go, F points at what is under the crosshair. */
  private aim(ctx: AbilityContext): void {
    const { dir, f, j } = this;
    const look = ctx.intents.cameraForward;
    const { growth, loadTime, swingTime } = this.tuning;
    const { position } = ctx.self;
    this.yaw = yawFromDirection(look.x, look.z);
    j.copy(position).y += HALF_J;
    swingAt(position, this.yaw, growth, 1, _from, _way);
    dir.copy(ctx.aim.point).sub(_from);
    if (dir.length() < NEAR || dir.x * look.x + dir.z * look.z <= 0) dir.copy(look);
    dir.normalize();
    if (Math.asin(dir.y) < STEEPEST) {
      const across = Math.cos(STEEPEST) / (Math.hypot(dir.x, dir.z) || 1);
      dir.set(dir.x * across, Math.sin(STEEPEST), dir.z * across);
    }
    swingAt(position, this.yaw, growth, this.phase === 'swing' ? Math.min(1, this.time / swingTime) : 0, f, _way);
    // Taken hold of first, then hoisted up.
    if (this.phase === 'load') carry(position, this.fromF, f, MathUtils.smoothstep(this.time, 0.2 * loadTime, loadTime));
    ctx.motor.face(this.yaw);
  }

  private fire(ctx: AbilityContext): void {
    const { path, j, f, dir, tuning: t } = this;
    // Out of any wall J stands against.
    _to.subVectors(f, j);
    const out = _to.length();
    if (ctx.physics.castSphere(j, J_BODY.radius, _to.divideScalar(out), out, SOLIDS, _hit)) f.copy(j).addScaledVector(_to, _hit.distance);
    const gap = Math.max(t.followGap, f.distanceTo(j));
    path.start(f, j, gap);
    this.trail = -gap;
    this.phase = 'fly';
    this.time = this.blocked = 0;
    this.hits.begin();
    ctx.motor.useTuning(null);
    ctx.motor.requestState(LAUNCH);
    this.cooldown.start(t.cooldown);
    this.skyward = dir.y > Math.sin(MathUtils.degToRad(t.parasolAngle));
    this.state.velocity.copy(dir).multiplyScalar(t.flySpeed);
    this.announce(ctx, 'fire');
  }

  private fly(ctx: AbilityContext, duo: Duo, dt: number): void {
    const { dir, path, state, tuning: t } = this;
    this.time += dt;
    // Taken by something that skipped the gate, or stuck behind something.
    if (this.time > 2 * dt && ctx.motor.snapshot.stateId !== LAUNCH) {
      this.drop(ctx);
      return;
    }
    this.blocked = state.short > SHORT ? this.blocked + dt : 0;
    if (this.blocked >= SHORT_TIME) {
      state.velocity.set(0, 0, 0);
      this.finish(ctx, 'end');
      return;
    }
    const step = t.flySpeed * dt;
    // From the ground up to right behind him.
    const chase = this.trail + step * t.catchUp;
    if (this.phase === 'stuck') {
      this.trail = Math.min(path.length - STOP, chase);
      if (this.time >= t.stickTime - 1e-9 && this.trail >= path.length - STOP - 1e-6) this.finish(ctx, 'land');
      return;
    }
    if (this.phase !== 'fly') {
      this.sink(ctx, duo, dt);
      return;
    }
    // His sword's tip is what hits the world.
    const struck = ctx.physics.castSphere(path.head, POINT, dir, step + TIP, SOLIDS, _hit);
    const moved = struck ? Math.max(0, _hit.distance - TIP) : step;
    _to.copy(path.head).addScaledVector(dir, moved);
    this.hits.pierce(ctx, t, path.head, _to, dir);
    path.advance(_to);
    this.trail = Math.min(chase, path.length - t.followGap);
    this.f.copy(path.head);
    if (struck) {
      this.phase = 'stuck';
      this.time = 0;
      this.trail = Math.min(this.trail, path.length - STOP);
      state.velocity.set(0, 0, 0);
      _to.addScaledVector(dir, _hit.distance - moved);
      this.hits.impact(ctx, t, _to, _hit.normal);
    } else if (this.time < t.flyTime - 1e-9) return;
    else if (this.skyward) {
      this.phase = 'coast';
      this.drift.start(state.velocity, t.coast);
    } else if (dir.y > DOWNWARD || this.time > LONGEST || this.path.bent) {
      // Nothing ahead: he noses over, still an arrow, until he hits the floor.
      this.path.bent = true;
      state.velocity.y -= ctx.movement.air.gravity * dt;
      dir.copy(state.velocity).normalize();
      state.velocity.copy(dir).multiplyScalar(t.flySpeed);
    }
  }

  /** Up to the top, under the parasol, and back to F's side. */
  private sink(ctx: AbilityContext, duo: Duo, dt: number): void {
    const { drift, f, j, path } = this;
    const { intents, physics } = ctx;
    drift.move(physics, this.tuning, ctx.movement.air.gravity, intents, f, dt);
    this.state.velocity.copy(drift.velocity);
    if (this.phase === 'coast') {
      this.trail += f.distanceTo(path.head);
      path.advance(f);
      if (!drift.falling) return;
      this.phase = 'drift';
      path.at(this.trail, j);
      drift.open(f, j);
      intents.consume('slide', RECENT); // an old press doesn't let go
      this.announce(ctx, 'open');
      return;
    }
    const { spacing, laneAngle } = duo.slots;
    if (this.phase === 'drift') {
      const look = intents.cameraForward;
      this.yaw = yawFromDirection(look.x, look.z);
      const down = drift.landed(physics, f);
      if (down || intents.consume('slide', RECENT)) {
        this.phase = 'fold';
        drift.fold(f, j, !down);
        this.announce(ctx, 'fold');
      }
    } else drift.landed(physics, f);
    drift.place(f, this.yaw, spacing, MathUtils.degToRad(laneAngle), j);
    if (drift.folded) this.finish(ctx, 'end');
  }

  /** The leader goes to their place, and the partner is put in the other. */
  private place(ctx: AbilityContext, duo: Duo): void {
    const { f, j, path, state } = this;
    const { yaw } = this;
    if (this.flying) {
      if (this.phase !== 'drift' && this.phase !== 'fold') path.at(this.trail, j);
      this.stand(ctx, duo.jLeads ? j : f, duo.jLeads ? HALF_J : HALF_F, state.target);
      ctx.motor.face(yaw);
    }
    if (duo.jLeads && this.loading) _feet.copy(f).y -= HALF_F;
    else this.stand(ctx, duo.jLeads ? f : j, duo.jLeads ? HALF_F : HALF_J, _feet);
    duo.partner.place(_feet, yaw);
  }

  /** The feet of someone upright with their middle at `middle`, never under the floor. */
  private stand(ctx: AbilityContext, middle: Readonly<Vector3>, half: number, out: Vector3): void {
    out.copy(middle);
    out.y -= ctx.physics.raycast(out, DOWN, half, SOLIDS, _hit) ? _hit.distance : half;
  }

  /** No cooldown: he hops down again. */
  private letDown(ctx: AbilityContext): void {
    this.phase = 'off';
    ctx.motor.useTuning(null);
    ctx.gate.end('special');
    this.announce(ctx, 'down');
  }

  /** They go on at the speed they have. */
  private finish(ctx: AbilityContext, how: string): void {
    this.phase = 'off';
    this.state.release = true;
    ctx.gate.end('special');
    this.announce(ctx, how);
  }

  /** Launched, or moved by something else. */
  drop(ctx: AbilityContext): void {
    if (!this.busy) return;
    const { loading } = this;
    this.phase = 'off';
    if (loading) ctx.motor.useTuning(null);
    ctx.gate.end('special');
    this.announce(ctx, 'cancel');
  }

  private announce(ctx: AbilityContext, variant: string, duration?: number, radius?: number): void {
    const { x, y, z } = this.f;
    ctx.events.emit('ability:used', { ability: 'fnj.launch', variant, duration, radius, x, y, z });
  }

  /** The motor's own reset restores the profile and the state. */
  reset(): void {
    this.phase = 'off';
    this.wanted = false;
  }
}
