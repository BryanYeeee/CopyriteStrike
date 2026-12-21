// The flank's rules (docs/characters/m-man.md §8.3): who it goes behind, and what the primed
// smash hits. ZoomAbility owns the buttons and calls in here.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { Layer } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext } from '../../types';
import { FLANK, FlankState, SMASH_CONTACT, SMASH_TIME } from './FlankState';
import { flankSection, type FlankTuning } from './flankTuning';

const _chest = new Vector3();
const _their = new Vector3();
const _dir = new Vector3();
const _flat = new Vector3();
const _at = new Vector3();
const sight = createHit();

export class Flank {
  readonly cooldown = new Cooldown();
  private tuning!: FlankTuning;
  private state!: FlankState;
  private ctx!: AbilityContext;
  private running = false;
  /** The one last gone behind: a tap goes for them again while this has not run out. */
  private last: Combatant | null = null;
  private readonly memory = new Cooldown();
  /** LMB pressed on the way round: the smash goes as soon as he arrives. */
  private buffered = false;
  private struck = false;
  private arrived = false;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  get active(): boolean { return this.running; }

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(flankSection, { owner: ctx.def.id });
    this.state = new FlankState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  /** The enemy a tap would go behind, or null. */
  find(ctx: AbilityContext): Combatant | null {
    const t = this.tuning;
    _chest.copy(ctx.self.position).y += ctx.self.height / 2;
    const reachable = (c: Combatant): boolean => {
      _their.copy(c.position).y += c.height / 2;
      const distance = _dir.copy(_their).sub(_chest).length();
      if (distance > t.flankRange || distance < 1e-3) return false;
      return !ctx.physics.raycast(_chest, _dir.divideScalar(distance), distance, Layer.WORLD, sight);
    };
    const aimed = ctx.aim.target;
    if (aimed && reachable(aimed)) return aimed;
    const range = t.flankRange + ctx.aim.origin.distanceTo(_chest);
    const found = ctx.combat.findInCone(
      ctx.aim.origin, ctx.aim.dir, t.flankAssist, range, ctx.self.id, reachable,
    );
    if (found) return found;
    return !this.memory.ready && this.last && reachable(this.last) ? this.last : null;
  }

  /** Goes behind `target`; false while it cools down or something forbids it. */
  start(ctx: AbilityContext, target: Combatant, onCancel: () => void): boolean {
    if (!this.cooldown.ready || !ctx.gate.allows('flank')) return false;
    const yaw = Math.atan2(-ctx.intents.cameraForward.x, -ctx.intents.cameraForward.z);
    this.state.aim(target, yaw);
    this.last = target;
    this.memory.start(this.tuning.primeTime);
    this.running = true;
    this.buffered = this.struck = this.arrived = false;
    ctx.gate.begin('flank', () => {
      this.stop();
      onCancel();
    });
    if (ctx.motor.snapshot.stateId !== FLANK) ctx.motor.requestState(FLANK);
    return true;
  }

  tick(dt: number): void {
    this.cooldown.tick(dt);
    this.memory.tick(dt);
  }

  forget(): void {
    this.cooldown.start(0);
    this.memory.start(0);
    this.last = null;
  }

  /** An LMB that came before the flank did: smash on arrival. */
  queueSmash(): void { this.buffered = true; }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.ctx.gate.end('flank');
  }

  /** While it runs: LMB is the smash. */
  update(ctx: AbilityContext, fresh: boolean): void {
    if (!this.running) return;
    if (!fresh && ctx.motor.snapshot.stateId !== FLANK) {
      this.stop();
      return;
    }
    const state = this.state;
    if (ctx.buttons.raw('primary').pressed) this.buffered = true;
    ctx.buttons.claim('primary');
    if (state.phase !== 'travel' && !this.arrived) {
      this.arrived = true;
      this.cooldown.start(this.tuning.flankCooldown);
      ctx.events.emit('ability:used', { ability: FLANK, variant: 'arrive' });
    }
    if (this.buffered && state.phase === 'primed') {
      this.buffered = false;
      state.smash();
      ctx.events.emit('ability:used', { ability: FLANK, variant: 'smash', hand: 'R', duration: SMASH_TIME });
    }
    if (state.phase === 'smash' && !this.struck && state.time >= SMASH_CONTACT - 1e-9) this.hit(ctx);
  }

  /** At the one he flanked if he can reach, else wherever he aims. */
  private hit(ctx: AbilityContext): void {
    this.struck = true;
    const t = this.tuning;
    const target = this.state.target;
    _chest.copy(ctx.self.position).y += ctx.self.height / 2;
    let victim: Combatant | null = null;
    if (target) {
      _dir.copy(target.position).setY(target.position.y + target.height / 2).sub(_chest);
      if (_dir.length() <= t.primeReach) victim = target;
    }
    if (!victim) _dir.copy(ctx.aim.point).sub(_chest);
    _dir.normalize();
    _at.copy(_chest).addScaledVector(_dir, t.primeReach / 2);
    if (!victim) {
      ctx.combat.forEachInRadius(_at, t.primeReach / 2, ctx.self.id, (c) => { victim ??= c; });
    }
    if (!victim) return;
    const spec = this.spec;
    spec.damage = t.smashDamage;
    spec.baseKnockback = t.smashBase;
    spec.knockbackGrowth = t.smashGrowth;
    spec.launchAngle = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
    spec.landing = 'bounce';
    _flat.set(_dir.x, 0, _dir.z).normalize();
    _at.copy((victim as Combatant).position).y += (victim as Combatant).height * 0.6;
    ctx.combat.dealHit(victim, spec, _flat, ctx.self.id, FLANK, _at);
    this.state.freeze = t.smashFreeze;
    ctx.events.emit('ability:used', {
      ability: FLANK, variant: 'hit', duration: t.smashFreeze, x: _at.x, y: _at.y, z: _at.z,
    });
  }
}
