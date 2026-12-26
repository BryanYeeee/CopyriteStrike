import { Vector3 } from 'three';
import { areAllies } from '../../combat/CombatWorld';
import type { Combatant, HitSpec } from '../../combat/types';
import type { ButtonState } from '../../input/actions';
import { yawFromDirection } from '../../movement/states/common';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit } from '../../physics/PhysicsWorld';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus } from '../types';
import { BLUE_J_BODY, constrain, Flank, follow, J_BODY } from './formation';
import { SWORDS } from './swords';
import { duoSection, type DuoTuning } from './tuning';

const _origin = new Vector3();
const _destination = new Vector3();
const _point = new Vector3();
const _toward = new Vector3();
const _wall = createHit();
const ATTACK_STATES = ['ground', 'air', 'slide'];
const SWORD = '<path d="m5 19 3-3m-3-4 7 7M8 14 17 4l4-1-1 5-10 9"/>';
const FIST = '<path d="M5 19 2 10l3-1V5h4V3h4v1h4v2h4v9l-4 5H6ZM5 9h8v4H8m1-8v4m4-5v5m4-3v5"/>';
const SWITCH = '<path d="M2 7h19l-5-5m6 15H3l5 5"/>';
const FORM = '<circle cx="12" cy="12" r="10"/><path d="M6 12h2m0-5 1 2m3-4v3m4-1-1 2m1 3h2M9 16a3 3 0 0 1 6 0"/>';

/** One motor and damage meter. Each attack has two distinct origins and contact ticks. */
export class DoubleControl implements AbilityModule {
  readonly id = 'fnj.duo';
  private tuning!: DuoTuning;
  private offReset!: () => void;
  private readonly partner = new Vector3();
  private away = false;
  private readonly forward = new Vector3();
  private jLeads = false;
  private blue = false;
  private swordIndex = 0;
  private switchQueued = false;
  private attackQueued = false;
  private walkLeft = 0;
  private target: Combatant | null = null;
  private hitThisAttack = false;
  private lock = 0;
  private readonly route = new Flank();
  private elapsed = 0;
  // Hold timings through the swing so a panel edit cannot skip or repeat a hit.
  private windup = 0;
  private delay = 0;
  private recovery = 0;
  private readonly strike: AbilityStatus = { label: 'Slash', icon: SWORD, active: false, cooldown: 0 };
  private readonly swap: AbilityStatus = { label: 'Switch to J', icon: SWITCH, active: false, cooldown: 0 };
  private readonly sword: AbilityStatus = { label: '', icon: SWORD, active: false, cooldown: 0 };
  private readonly form: AbilityStatus = { label: '', icon: FORM, active: false, cooldown: 0 };
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(duoSection, { owner: ctx.def.id });
    this.updateLabels();
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (this.target?.id === target) this.forget();
      if (target === ctx.self.id) {
        this.announceLeader(ctx);
        this.announceSword(ctx);
        this.announceForm(ctx);
      }
    });
  }

  status(): AbilityStatus { return this.strike; }
  slotStatus(slot: AbilitySlot): AbilityStatus | null {
    if (slot === 'd2') return this.jLeads ? this.form : this.sword;
    return slot === 'd1' ? this.swap : null;
  }

  statusTag(): string { return this.jLeads ? 'J LEADS' : 'F LEADS'; }
  hudForm(): string | null { return this.jLeads ? 'j' : null; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { motor, self, buttons } = ctx;
    const t = this.tuning;
    if (this.target) {
      this.lock -= dt;
      if (this.lock <= 0 || ctx.combat.get(this.target.id) !== this.target ||
        self.position.distanceTo(this.target.position) > t.leash) this.forget();
    }

    this.walkLeft = Math.max(0, this.walkLeft - dt);
    if (!this.walkLeft && buttons.get('d1').pressed) this.switchQueued = true;
    // Let both partners finish contact before trading places.
    if (this.switchQueued && (!this.strike.active || this.elapsed >= this.delay + this.windup)) {
      this.switchQueued = false;
      const jBody = this.blue ? BLUE_J_BODY : J_BODY;
      if (motor.resizeBody(this.jLeads ? ctx.def.body : jBody)) {
        this.jLeads = !this.jLeads;
        this.walkLeft = t.swapTime;
        this.updateLabels();
        this.announceLeader(ctx);
      }
    }
    if (buttons.get('d2').pressed) {
      if (!this.jLeads) {
        this.swordIndex = (this.swordIndex + 1) % SWORDS.length;
        this.announceSword(ctx);
      } else if (motor.resizeBody(this.blue ? J_BODY : BLUE_J_BODY)) {
        this.blue = !this.blue;
        this.announceForm(ctx);
      }
      this.updateLabels();
    }
    this.swap.active = this.walkLeft > 0;
    const canAttack = ATTACK_STATES.includes(motor.snapshot.stateId);
    if (!canAttack) this.attackQueued = false;
    else if (this.swap.active && button.pressed) this.attackQueued = true;
    if (!canAttack && this.strike.active) this.cancel(ctx);
    if (!this.strike.active && !this.swap.active && canAttack && (button.pressed || button.held || this.attackQueued)) {
      this.attackQueued = false;
      this.hitThisAttack = false;
      this.elapsed = 0;
      this.windup = t.windup;
      this.delay = t.delay;
      this.recovery = t.recovery;
      this.strike.active = true;
      this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
      ctx.gate.begin(this.id, () => this.cancel(ctx));
    }
    const yaw = this.strike.active ? yawFromDirection(this.forward.x, this.forward.z) : self.facingYaw;
    if (this.strike.active) motor.face(yaw);
    follow(self.position, yaw, _destination);
    const flanking = this.target !== null && this.route.update(self.position, this.target, _destination, t, dt);
    // Keep the last foot position when lock breaks. Run faster than a sprint
    // so the partner can regain their slot even if the leader keeps moving.
    const step = (ctx.movement.ground.sprintSpeed + t.flankSpeed) * dt;
    const distance = this.partner.distanceTo(_destination);
    const catchingUp = this.away && distance > step;
    if (catchingUp) this.partner.lerp(_destination, step / distance);
    else this.partner.copy(_destination);
    const constrained = constrain(ctx, this.partner);
    motor.attachPoint = this.away || flanking || constrained ? this.partner : null;
    this.away = flanking || catchingUp;

    if (this.strike.active) {
      const { windup, delay, recovery } = this;
      const before = this.elapsed;
      this.elapsed += dt;
      if (before === 0) {
        this.attack(ctx, false, false);
        ctx.events.emit('ability:used', {
          ability: 'fnj.windup', variant: this.jLeads ? 'slash' : 'punch', duration: delay,
        });
      }
      if (before < delay && this.elapsed >= delay) this.attack(ctx, true, false);
      if (before < windup && this.elapsed >= windup) this.attack(ctx, false, true);
      const second = delay + windup;
      if (before < second && this.elapsed >= second) {
        this.attack(ctx, true, true);
        this.route.afterAttack();
      }
      this.strike.cooldown = Math.max(0, 1 - this.elapsed / (second + recovery));
      if (!this.strike.cooldown) {
        this.strike.active = false;
        ctx.gate.end(this.id);
      }
    }
    this.strike.progress = this.target ? Math.min(1, this.lock / t.lockTime) : undefined;
  }

  private attack(ctx: AbilityContext, assist: boolean, contact: boolean): void {
    const punch = assist !== this.jLeads;
    const t = this.tuning;
    const reach = punch ? t.fistReach : t.swordReach;
    const shoulder = this.blue ? 1.84 : 0.79;
    _origin.copy(assist ? this.partner : ctx.self.position).y += punch ? shoulder : 1.15;
    // The assist can turn in toward the marked enemy, including from the far side.
    let best: Combatant | null = null;
    let distance = Infinity;
    for (const c of ctx.combat.all) {
      if (c === ctx.self || areAllies(ctx.self, c)) continue;
      _point.copy(c.position).y += Math.min(c.height - c.radius, Math.max(c.radius, _origin.y - c.position.y));
      _toward.subVectors(_point, _origin);
      const d = _toward.length();
      if (d > reach + c.radius) continue;
      const marked = assist && c === this.target;
      if (!marked && (d >= distance || _toward.dot(this.forward) < d * (punch ? 0.72 : 0.35))) continue;
      if (ctx.physics.raycast(_origin, _toward.normalize(), d, SOLIDS, _wall)) continue;
      best = c;
      distance = d;
      if (marked) break;
    }
    if (best) {
      _point.copy(best.position).y += Math.min(best.height * 0.6, _origin.y - best.position.y + 0.35);
    } else {
      const length = ctx.physics.raycast(_origin, this.forward, reach, SOLIDS, _wall) ? _wall.distance : reach;
      _point.copy(_origin).addScaledVector(this.forward, length);
    }
    const ability = punch ? 'fnj.punch' : 'fnj.slash';
    if (!contact) {
      ctx.events.emit('ability:used', {
        ability, x: _point.x, y: _point.y, z: _point.z, duration: this.windup + this.recovery,
        charge: this.windup / (this.windup + this.recovery),
      });
      return;
    }
    if (!best) return;
    // Both contacts belong to one Q. Either can be its first successful hit.
    if (best !== this.target) this.forget();
    else if (!this.hitThisAttack) this.route.active = true;
    this.hitThisAttack = true;
    this.target = best;
    this.lock = t.lockTime;
    this.hit.damage = punch ? t.fistDamage : t.swordDamage;
    // Keep the opener in reach for the delayed assist. The second contact launches.
    this.hit.baseKnockback = assist ? t.base : t.setupSpeed;
    this.hit.knockbackGrowth = assist ? t.growth : 0;
    this.hit.launchAngle = t.angle;
    this.hit.sparkColor = punch ? (this.blue ? 0x27e4ff : 0xff9a22) : SWORDS[this.swordIndex]!.spark;
    ctx.combat.dealHit(best, this.hit, _toward.subVectors(_point, _origin), ctx.self.id, ability, _point);
  }

  private forget(): void {
    this.target = null;
    this.lock = 0;
    this.route.reset();
  }

  private announceLeader(ctx: AbilityContext): void {
    ctx.events.emit('ability:used', { ability: 'fnj.lead', variant: this.jLeads ? 'j' : 'f', duration: this.walkLeft });
  }

  private announceSword(ctx: AbilityContext): void {
    ctx.events.emit('ability:used', { ability: 'fnj.sword', variant: SWORDS[this.swordIndex]!.name });
  }

  private announceForm(ctx: AbilityContext): void {
    ctx.events.emit('ability:used', { ability: 'fnj.form', variant: this.blue ? 'blue' : 'gold' });
  }

  private cancel(ctx: AbilityContext): void {
    this.strike.active = this.switchQueued = false;
    this.strike.cooldown = 0;
    ctx.gate.end(this.id);
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  reset(): void {
    this.forget();
    this.away = false;
    this.swordIndex = 0;
    this.blue = false;
    this.strike.active = this.jLeads = this.switchQueued = false;
    this.strike.cooldown = 0;
    this.walkLeft = 0;
    this.swap.active = this.attackQueued = false;
    this.strike.progress = undefined;
    this.updateLabels();
  }

  private updateLabels(): void {
    this.form.label = this.blue ? 'Blue form' : 'Gold form';
    this.form.tint = this.blue ? '#4adffa' : '#ffcb39';
    const blade = SWORDS[this.swordIndex]!;
    this.sword.label = blade.name + ' sword';
    this.sword.tint = blade.tint;
    this.strike.label = this.jLeads ? 'Punch' : 'Slash';
    this.strike.icon = this.jLeads ? FIST : SWORD;
    this.swap.label = this.jLeads ? 'Switch to F' : 'Switch to J';
  }

  dispose(): void { this.offReset(); }
}
