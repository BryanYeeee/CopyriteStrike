// The dinosaur's smash jump (docs/characters/george-pig.md §11): every jump as a dinosaur is a
// charge-and-leap, and the landing is a shockwave sized by the charge. A passive; the state does
// the moving, this takes the jump press and does the hitting.
import * as THREE from 'three';
import type { Combatant, HitSpec } from '../../../../combat/types';
import type { ButtonState } from '../../../../input/actions';
import type { AbilityContext, AbilityModule } from '../../../types';
import { HOP_ABILITY } from '../../hop/HopState';
import { GEORGE_BODY_ID, type GeorgeBody } from '../../GeorgeBody';
import { SMASH_STATE, SmashState } from './SmashState';
import { dinoSmashSection, type DinoSmashTuning } from './tuning';

export const SMASH_ID = 'george.smash';
const _centre = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hit = new THREE.Vector3();

export class DinoSmashAbility implements AbilityModule {
  readonly id = SMASH_ID;
  state!: SmashState;
  private tuning!: DinoSmashTuning;
  private readonly offs: (() => void)[] = [];
  private leaping = false;
  private charge = 0;
  private airTime = 0;
  private sawAir = false;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(dinoSmashSection, { owner: ctx.def.id });
    // Every landing of the stomp-run hop slams the ground.
    this.offs.push(ctx.events.on('ability:used', ({ ability, variant }) => {
      if (ability !== HOP_ABILITY || variant !== 'land') return;
      if (ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form !== 'dino') return;
      this.slam(ctx, this.tuning.smashHopCharge);
    }));
    this.state = new SmashState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, dt: number): void {
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    const snap = ctx.motor.snapshot;
    if (body?.form !== 'dino') {
      this.leaping = false;
      return;
    }
    if (snap.stateId === SMASH_STATE) this.charge = this.state.charge;
    if (this.state.leapt) {
      this.state.leapt = false;
      this.leaping = true;
      this.airTime = 0;
      this.sawAir = false;
    }
    if (this.leaping) this.track(ctx, snap.grounded, snap.stateId, dt);
    if (snap.stateId === 'ground' && snap.grounded &&
      ctx.intents.consume('jump', ctx.movement.air.jumpBufferTime)) {
      ctx.motor.requestState(SMASH_STATE);
    }
  }

  reset(): void {
    this.leaping = false;
  }

  dispose(): void {
    for (const off of this.offs) off();
  }

  /** The leap ends when he is down again after having been up. */
  private track(ctx: AbilityContext, grounded: boolean, stateId: string, dt: number): void {
    if (!grounded) {
      this.sawAir = true;
      this.airTime += dt;
      return;
    }
    if (!this.sawAir || stateId === SMASH_STATE) return;
    this.leaping = false;
    if (this.airTime >= this.tuning.smashMinAir) this.slam(ctx, this.charge);
  }

  private slam(ctx: AbilityContext, c: number): void {
    const t = this.tuning;
    const radius = THREE.MathUtils.lerp(t.smashMinRadius, t.smashRadius, c);
    const damage = THREE.MathUtils.lerp(t.smashMinDamage, t.smashDamage, c);
    const { position } = ctx.motor.snapshot;
    _centre.copy(position);
    ctx.events.emit('ability:used', {
      ability: SMASH_ID, variant: 'slam', x: position.x, y: position.y, z: position.z, charge: c,
    });
    ctx.combat.forEachInRadius(_centre, radius, ctx.self.id, (target: Combatant) => {
      const away = Math.hypot(target.position.x - _centre.x, target.position.z - _centre.z) / radius;
      const falloff = 1 - (1 - t.smashEdge) * Math.min(1, away);
      _dir.set(target.position.x - _centre.x, 0, target.position.z - _centre.z);
      if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, -1);
      _dir.normalize();
      this.spec.damage = damage * falloff;
      this.spec.baseKnockback = t.smashBaseKnockback * falloff * (0.5 + 0.5 * c);
      this.spec.knockbackGrowth = t.smashKnockbackGrowth;
      this.spec.launchAngle = t.smashLaunchAngle;
      _hit.copy(target.position).y += target.height * 0.5;
      ctx.combat.dealHit(target, this.spec, _dir, ctx.self.id, `${SMASH_ID}.slam`, _hit);
    });
  }
}
