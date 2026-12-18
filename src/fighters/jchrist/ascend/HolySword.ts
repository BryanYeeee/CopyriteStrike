// Fixed-step attacks. The presenter animates each stroke from its start event.
import { MathUtils, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityStatus } from '../../types';
import { aimYaw } from '../aiming';
import { JCHRIST_ICONS } from '../icons';
import { SLAM_STATE } from './SwordSlamState';
import { SLAM_LINE_ID, type SlamLine } from './SlamLine';
import type { SwordTuning } from './swordTuning';
import type { AscendTuning } from './tuning';

export const SWORD_ID = 'jchrist.sword';
export const CHOP_ID = 'jchrist.chop';
export const DRAW_TIME = 0.68;
/** Share of a stride completed by this point in a chop. Plant just before contact. */
export function chopStride(phase: number): number {
  return MathUtils.smoothstep(phase, 0.12, 0.48);
}

const CHOPS = ['chop1', 'chop2', 'chop3'];
/** A heavy blade: every stroke takes longer to wind and drag, and the slam longest. */
export const STAGE_FACTOR = [1.15, 1.15, 1.7] as const;
const LABELS = ['Chop', 'Chop 1', 'Chop 2', 'Smash'];
const _origin = new Vector3();
const _target = new Vector3();
const _dir = new Vector3();
const _wall = createHit();
const _tip = new Vector3();
/** How far (m) from the plane of his facing a flip still catches. */
export const FLIP_PLANE = 1;
/** How far ahead of him the third stroke bites the ground (m). */
const SLAM_REACH = 2.5;

/** Local presentation follows fixed-step time even in slow motion or hitstop. */
export interface SwordClock {
  /** 0 = the ground top, 1 = the vertical air flip. */
  readonly flipBlend: number;
  readonly holding: boolean;
  readonly drawLeft: number;
  readonly strokeTime: number;
  readonly turns: number;
}

export class HolySword implements SwordClock {
  readonly chop: AbilityStatus = { label: 'Chop', active: false, cooldown: 0, icon: JCHRIST_ICONS.sword };
  readonly spin: AbilityStatus = { label: 'Spin', active: false, cooldown: 0, icon: JCHRIST_ICONS.spin };
  drawLeft = 0;
  /** LMB is held (or a stroke is running) with the sword drawn: he trudges. */
  holding = false;
  /** 0 = the top, 1 = the vertical flip: eases over `flipBlendTime` as he leaves or meets the ground. */
  flipBlend = 0;
  /** 0..1 over `spinRampTime` while RMB is held. */
  spinRamp = 0;
  get flipping(): boolean {
    return this.spin.active && this.flipBlend >= 0.5;
  }
  private stage = 0;
  private queued = 0;
  strokeTime = 0;
  private duration = 0;
  private grace = 0;
  turns = 0;
  private readonly lastPass = new Map<Combatant, number>();
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private yaw = 0;
  /** 0..1 over `chopRampTime` while LMB is held: how far the combo has sped up. */
  ramp = 0;
  private readonly hitNow = new Set<Combatant>();
  private readonly impactHit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(
    private readonly ctx: AbilityContext, private readonly t: AscendTuning,
    private readonly look: SwordTuning, private readonly line: SlamLine,
  ) {}

  /** Chop speed now: 1 up to `chopSpeedMax`. */
  get speed(): number {
    return 1 + (this.look.chopSpeedMax - 1) * this.ramp;
  }

  /** The sword has left his hands: whatever stroke or spin was running ends. */
  cancel(): void {
    if (this.spin.active || this.chop.active) this.signal('ready');
    this.clear();
  }

  equip(): void {
    this.drawLeft = DRAW_TIME;
    this.signal('draw');
  }

  stow(): void {
    this.clear();
    this.signal('stow');
  }

  update(dt: number): void {
    const { buttons, motor, gate, self } = this.ctx;
    if (!gate.allows('sword') || !gate.isRunning('sword') || motor.snapshot.stateId === 'combat.launch' || motor.snapshot.stateId === SLAM_STATE || self.reel) {
      if (this.spin.active || this.chop.active) this.signal('ready');
      this.clear();
      return;
    }
    const held = buttons.raw('secondary').held;
    if (this.spin.active && !held) {
      this.clear();
      this.signal('ready');
    }
    const holding = buttons.raw('primary').held;
    this.holding = holding || this.chop.active;
    if (holding && !this.spin.active) this.ramp = Math.min(1, this.ramp + dt / Math.max(this.look.chopRampTime, 1e-3));
    if (buttons.raw('primary').pressed && !this.spin.active && this.stage + this.queued < 3) {
      this.queued++;
    }
    this.drawLeft = Math.max(0, this.drawLeft - dt);
    if (this.drawLeft > 0) return;

    if (!this.chop.active) {
      if (this.queued > 0) this.beginChop();
      else if (held && !this.spin.active) {
        this.clear();
        this.spin.active = true;
        this.signal('spin');
      } else if (this.stage && (this.grace -= dt) <= 0) this.clear();
    }
    if (!this.chop.active && !this.spin.active) return;
    this.yaw = aimYaw(this.ctx);
    motor.face(this.yaw);
    if (this.spin.active) {
      // One continuous turn count: the rate eases from the top's to the flip's, so the angle never jumps.
      const { look } = this;
      this.spinRamp = Math.min(1, this.spinRamp + dt / Math.max(look.spinRampTime, 1e-3));
      const toward = this.ctx.motor.snapshot.grounded ? 0 : 1;
      const blendStep = dt / Math.max(look.flipBlendTime, 1e-3);
      this.flipBlend += Math.max(-blendStep, Math.min(blendStep, toward - this.flipBlend));
      const top = this.t.spinRate + (look.spinRateMax - this.t.spinRate) * this.spinRamp;
      const flip = look.flipRate + (look.flipRateMax - look.flipRate) * this.spinRamp;
      this.turns += dt * (top + (flip - top) * this.flipBlend);
      if (!this.flipping) this.yaw += this.turns * Math.PI * 2;
      this.strike();
      return;
    }
    const contact = this.duration * 0.5;
    const before = this.strokeTime;
    this.strokeTime += dt;
    const advance = chopStride(this.strokeTime / this.duration) - chopStride(before / this.duration);
    if (advance > 0) {
      const step = this.t.chopStep * advance * (this.sprintStrike ? this.look.sprintChopLunge : 1);
      motor.addGroundMove(-Math.sin(this.yaw) * step, -Math.cos(this.yaw) * step);
    }
    if (before < contact && this.strokeTime >= contact) this.strike();
    // The sprint uppercut is quick, but he is left hanging after it.
    if (this.strokeTime >= this.duration + (this.sprintStrike ? this.look.sprintChopLag : 0)) {
      this.chop.active = false;
      // Held, the combo goes on: 1, 2, 3, then round to 1 again at the speed it has reached.
      if (holding && !this.spin.active) {
        if (this.stage === 3) this.stage = 0;
        this.queued = Math.max(this.queued, 1);
        this.grace = this.t.comboWindow;
      } else if (this.stage === 3) this.clear();
      else this.grace = this.t.comboWindow;
    }
  }

  private beginChop(): void {
    this.queued--;
    this.chop.active = true;
    // The first stroke out of a sprint hangs longer and lands harder.
    this.sprintStrike = this.stage === 0 && this.ctx.motor.snapshot.pose === 'sprint';
    this.stage++;
    this.chop.label = LABELS[this.stage]! + (this.speed > 1.05 ? ` ×${this.speed.toFixed(1)}` : '');
    this.strokeTime = 0;
    this.duration = this.t.chopTime * STAGE_FACTOR[this.stage - 1]! / this.speed * (this.sprintStrike ? this.look.sprintChopSpeed : 1);
    this.ctx.events.emit('ability:used', {
      ability: CHOP_ID, variant: this.sprintStrike ? 'chop4' : CHOPS[this.stage - 1], duration: this.duration,
    });
  }

  private signal(variant: string): void {
    this.ctx.events.emit('ability:used', { ability: SWORD_ID, variant });
  }

  private clear(): void {
    this.stage = this.queued = this.turns = this.grace = this.ramp = 0;
    this.spinRamp = this.flipBlend = 0;
    this.chop.active = this.spin.active = false;
    this.chop.label = LABELS[0]!;
    this.lastPass.clear();
  }

  private strike(): void {
    const { self, combat } = this.ctx;
    const { t, hit } = this;
    const final = this.stage === 3;
    const power = this.sprintStrike && !this.spin.active ? this.look.sprintChopPower : 1;
    hit.damage = power * (this.spin.active ? (this.flipping ? this.look.flipDamage : t.spinDamage) : final ? t.finisherDamage : t.chopDamage);
    hit.baseKnockback = power * (this.spin.active ? t.spinLaunch : final ? t.finisherLaunch : t.chopLaunch);
    hit.knockbackGrowth = final ? t.finisherGrowth : 0;
    hit.launchAngle = final ? 43 : 20;
    chestOf(self, _origin);
    this.hitNow.clear();
    combat.forEachInRadius(_origin, t.swordReach, self.id, this.contact);
    if (final && !this.spin.active && this.ctx.motor.snapshot.grounded) this.slamGround();
  }

  /** Stroke 3 on the ground: an impact where the blade bites, and the line running on from it. */
  private slamGround(): void {
    const { self, combat, events } = this.ctx;
    const { look, impactHit } = this;
    _tip.copy(self.position);
    _tip.x -= Math.sin(this.yaw) * SLAM_REACH;
    _tip.z -= Math.cos(this.yaw) * SLAM_REACH;
    impactHit.damage = look.slamImpactDamage;
    impactHit.baseKnockback = this.t.finisherLaunch;
    impactHit.knockbackGrowth = this.t.finisherGrowth;
    impactHit.launchAngle = 50;
    this.impactPoint = _tip;
    combat.forEachInRadius(_tip, look.slamImpactRadius, self.id, this.impactContact);
    events.emit('ability:used', { ability: SLAM_LINE_ID, variant: 'impact', x: _tip.x, y: _tip.y, z: _tip.z, radius: look.slamImpactRadius });
    this.line.start(_tip, this.yaw, this.hitNow);
  }

  private sprintStrike = false;
  private impactPoint = _tip;
  private readonly impactContact = (target: Combatant): void => {
    const { self, combat } = this.ctx;
    if (areAllies(self, target) || this.hitNow.has(target)) return;
    this.hitNow.add(target);
    chestOf(target, _target);
    _dir.subVectors(_target, this.impactPoint).setY(0.4);
    if (_dir.lengthSq() < 1e-6) _dir.set(-Math.sin(this.yaw), 0.4, -Math.cos(this.yaw));
    combat.dealHit(target, this.impactHit, _dir.normalize(), self.id, SLAM_LINE_ID, _target);
  };

  private readonly contact = (target: Combatant): void => {
    const { self, physics, combat } = this.ctx;
    if (areAllies(self, target)) return;
    const spinning = this.spin.active;
    chestOf(target, _target);
    _dir.subVectors(_target, _origin);
    const flat = Math.hypot(_dir.x, _dir.z);
    const dot = -Math.sin(this.yaw) * _dir.x - Math.cos(this.yaw) * _dir.z;
    const halfArc = spinning ? Math.PI / 8 : this.t.chopArc * Math.PI / 360;
    if (this.flipping) {
      // The vertical circle: anything within reach and close to the plane of his facing, once a flip.
      const side = Math.abs(Math.cos(this.yaw) * _dir.x - Math.sin(this.yaw) * _dir.z);
      if (side > FLIP_PLANE) return;
      if (this.turns - (this.lastPass.get(target) ?? -1) < 1) return;
    } else if (dot < flat * Math.cos(halfArc)) return;
    else if (spinning) {
      // A horizontal sweep can only catch capsules at blade height.
      if (_origin.y < target.position.y - 0.3 || _origin.y > target.position.y + target.height + 0.3) return;
      if (this.turns - (this.lastPass.get(target) ?? -1) < 0.9) return;
    }
    const distance = _dir.length();
    if (distance > 0 && physics.raycast(_origin, _dir.normalize(), distance, SOLIDS, _wall)) return;
    if (spinning) this.lastPass.set(target, this.turns);
    this.hitNow.add(target);
    combat.dealHit(target, this.hit, _dir, self.id, spinning ? SWORD_ID : CHOP_ID, _target);
  };
}
