// The dinosaur's LMB and RMB (docs/characters/george-pig.md §11.4–11.5). A passive: it reads the
// two buttons itself, and only while he is a dinosaur. Mud and Big Oink stand down then.
import * as THREE from 'three';
import type { ButtonState } from '../../../../input/actions';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus } from '../../../types';
import { GEORGE_ICONS } from '../../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../../GeorgeBody';
import { ATTACK_ACTION, ComboAttack } from './ComboAttack';
import { ROAR_ACTION, RoarAttack } from './RoarAttack';
import { tailAngle } from './tailAngle';
import { dinoAttackSection, type DinoAttackTuning } from './tuning';

export const DINO_ATTACKS_ID = 'george.dinoAttack';
const TINT = '#6cc24a';
const LABELS = ['Chomp', 'Tail', 'Tail'];
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _dir = new THREE.Vector3();

export class DinoAttacksAbility implements AbilityModule {
  readonly id = DINO_ATTACKS_ID;
  tuning!: DinoAttackTuning;
  combo!: ComboAttack;
  roar!: RoarAttack;
  private ctx!: AbilityContext;
  private readonly lmb: AbilityStatus = { label: 'Chomp', cooldown: 0, active: false, tint: TINT, icon: GEORGE_ICONS.jaw };
  private readonly rmb: AbilityStatus = { label: 'Roar', cooldown: 0, active: false, tint: TINT, hold: true, icon: GEORGE_ICONS.roar };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const t = (this.tuning = ctx.tuning.register(dinoAttackSection, { owner: ctx.def.id }));
    const body = () => ctx.module<GeorgeBody>(GEORGE_BODY_ID)!;
    this.combo = new ComboAttack(t, body);
    this.roar = new RoarAttack(t, body, () => this.combo.scale());
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, dt: number): void {
    const dino = ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form === 'dino';
    this.combo.tick(ctx, ctx.buttons.get('primary'), dt, dino);
    this.roar.tick(ctx, ctx.buttons.get('secondary'), dt, dino);
    if (dino && ctx.debug.on('capsule')) this.draw(ctx);
    this.lmb.label = LABELS[this.combo.step]!;
    this.lmb.active = this.combo.phase !== 'idle';
    this.rmb.cooldown = this.roar.cooldown.share;
    this.rmb.active = this.roar.phase !== 'idle';
  }

  /** While transformed, LMB and RMB show the dinosaur's moves. */
  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (this.ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form !== 'dino') return null;
    return slot === 'primary' ? this.lmb : slot === 'secondary' ? this.rmb : null;
  }

  reset(): void {
    this.combo.cancel(this.ctx);
    this.roar.end(this.ctx);
    this.ctx.gate.end(ATTACK_ACTION);
    this.ctx.gate.end(ROAR_ACTION);
  }

  dispose(): void {}

  /** F3: the chomp's sphere, the tail's sector edge and the roar's cone. */
  private draw(ctx: AbilityContext): void {
    const k = this.combo.scale();
    const t = this.tuning;
    const snap = ctx.motor.snapshot;
    const yaw = snap.facingYaw;
    if (this.combo.name === 'chomp') {
      _a.copy(snap.position).add(_b.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(t.chompReach * k));
      _a.y += t.chompHeight * k;
      ctx.debug.wireSphere(_a, t.chompRadius * k, 0xff8844);
    } else {
      const angle = tailAngle(this.combo.name, this.combo.progress, (t.tailArc * Math.PI) / 180);
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      _dir.set(
        -Math.sin(yaw) * c + -Math.cos(yaw) * s, 0, -Math.cos(yaw) * c + Math.sin(yaw) * s,
      );
      _a.copy(snap.position).y += ctx.motor.body.standingHeight * 0.4;
      _b.copy(_a).addScaledVector(_dir, t.tailReach * k);
      ctx.debug.line(_a, _b, 0xff8844);
    }
    this.roar.aim(ctx, _dir, _a);
    _b.copy(_a).addScaledVector(_dir, t.roarRange * k);
    ctx.debug.line(_a, _b, 0x88ccff);
  }
}
