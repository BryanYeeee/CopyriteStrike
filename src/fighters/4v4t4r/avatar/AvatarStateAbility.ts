import { Group, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, HintAction, PresentContext } from '../../types';
import { AVATAR_TINT, selection } from '../ElementSelection';
import { applyBurn } from '../fire/burn';
import { DIVE_ID } from '../fire/DiveState';
import { AVATAR_ICONS } from '../icons';
import { AvatarFlightState, FLIGHT_ID, type Rise } from './AvatarFlightState';
import { AvatarRings } from './AvatarRings';
import { AvatarView } from './AvatarView';
import { AvatarShots } from './shots';
import { avatarSection, type AvatarTuning } from './tuning';

export const AVATAR_ID = '4v4t4r.avatar';
const TAKEN: readonly AbilitySlot[] = ['d1', 'd2', 'd3', 'primary', 'secondary'];
/** Speed of each ring's shot: rock, water, fire. */
const SPEED = [55, 90, 75];
/** Where each stream leaves the ball, in metres right and up of her middle. */
const MUZZLE = [[2.6, 0], [-2.6, 0], [0, 2.6]] as const;
const from = new Vector3();
const dir = new Vector3();
const away = new Vector3();

/** 4: twenty seconds of flight inside three rings of elements. */
export class AvatarStateAbility implements AbilityModule {
  readonly id = AVATAR_ID;
  readonly inputWhileControlled = true;
  readonly icon = AVATAR_ICONS.avatar;
  readonly visual = new Group();
  private readonly shown: AbilityStatus = { label: 'Avatar State', cooldown: 0, active: false };
  private readonly disabled: AbilityStatus = {
    label: 'Avatar', cooldown: 0, active: false, icon: AVATAR_ICONS.disabled, tint: AVATAR_TINT,
  };
  private readonly volleyTile: AbilityStatus = {
    label: 'Elements', cooldown: 0, active: false, icon: AVATAR_ICONS.avatar, tint: AVATAR_TINT,
  };
  private readonly rebuildTile: AbilityStatus = {
    label: 'Rebuild', cooldown: 0, active: false, icon: AVATAR_ICONS.avatar, tint: AVATAR_TINT,
  };
  private readonly cooldown = new Cooldown();
  private readonly view = new AvatarView();
  private readonly shots = new AvatarShots();
  private fired = 0;
  private readonly rise: Rise = { left: 0 };
  private readonly kinds: ProjectileKind[] = [];
  private tuning!: AvatarTuning;
  private rings!: AvatarRings;
  private context!: AbilityContext;
  /** Seconds of the state left, or null. */
  private left: number | null = null;
  private grown = false;
  private holding: 'fire' | 'rebuild' | null = null;
  private time = 0;

  get active(): boolean { return this.left !== null; }
  get ammo(): AvatarRings { return this.rings; }

  init(ctx: AbilityContext): void {
    this.context = ctx;
    const t = this.tuning = ctx.tuning.register(avatarSection, { owner: ctx.def.id });
    this.rings = new AvatarRings(t);
    this.visual.add(this.view.root, this.shots.root);
    ctx.motor.registerState(new AvatarFlightState(t, this.rise));
    const hit = (damage: () => number, knock: number) => ({
      get damage() { return damage(); }, baseKnockback: knock, knockbackGrowth: knock, launchAngle: 30,
    });
    this.kinds.push({
      id: '4v4t4r.avatarRock', radius: 0.85, straightTime: 2, gravity: 0, lifetime: 1.5, splat: false,
      look: 'hidden', hit: hit(() => t.avatarRockDamage, 3),
      onImpact: (_p, at) => this.shots.impact(at, 0),
    }, {
      id: '4v4t4r.waterBeam', radius: 0.65, straightTime: 2, gravity: 0, lifetime: 1.5, splat: false,
      look: 'hidden', hit: hit(() => t.avatarWaterDamage, 1),
      onImpact: (_p, at, _n, target) => {
        this.shots.impact(at, 1);
        if (target) ctx.combat.applyEffect(target.id, ctx.self.id, { kind: 'slow', magnitude: 0.2, duration: 1 });
      },
    }, {
      id: '4v4t4r.fireBolt', fireLight: 25, radius: 0.75, straightTime: 2, gravity: 0, lifetime: 1.5, splat: false,
      look: 'hidden', hit: hit(() => t.avatarFireDamage, 2),
      onImpact: (_p, at, _n, target) => {
        this.shots.impact(at, 2);
        if (target) applyBurn(ctx, selection(ctx).fire, target.id);
      },
    });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    if (this.left === null) {
      // Shrinks back as soon as there is room.
      if (this.grown && ctx.motor.resizeBody(null)) this.grown = false;
      if (button.pressed && this.cooldown.ready && ctx.motor.snapshot.stateId !== DIVE_ID) this.start(ctx);
      return;
    }
    this.left -= dt;
    this.time += dt;
    // 4 again ends it early, once she has risen.
    if (this.left <= 1e-9 || (button.pressed && this.rise.left <= 0)) {
      this.end(ctx);
      return;
    }
    this.rise.left = Math.max(0, this.rise.left - dt);
    const primary = ctx.buttons.raw('primary');
    const secondary = ctx.buttons.raw('secondary');
    for (const slot of TAKEN) ctx.buttons.claim(slot);
    // A launch takes over; flight resumes when its hitstun ends.
    const state = ctx.motor.snapshot.stateId;
    if (state !== FLIGHT_ID && !state.startsWith('combat.')) ctx.motor.requestState(FLIGHT_ID);
    if (this.rise.left > 0 || state !== FLIGHT_ID) return;
    const before = this.rings.rebuilding;
    // One at a time: the button held first keeps her until it is let go.
    if (this.holding === 'fire' && !primary.held) this.holding = null;
    if (this.holding === 'rebuild' && !secondary.held) this.holding = null;
    this.holding ??= primary.held || primary.pressed ? 'fire' : secondary.held ? 'rebuild' : null;
    const volley = this.rings.tick(this.holding === 'fire', this.holding === 'rebuild', dt, (ring) => this.shoot(ctx, ring));
    // One palm push per segment spent, not per shot.
    if (volley && this.fired++ % Math.round(this.tuning.shotsPerSegment) === 0) ctx.events.emit('ability:used', { ability: AVATAR_ID, variant: 'volley' });
    if (this.rings.rebuilding !== before) {
      ctx.events.emit('ability:used', { ability: AVATAR_ID, variant: before ? 'rebuildEnd' : 'rebuild' });
    }
  }

  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (this.left === null) return null;
    if (slot === 'primary' || slot === 'secondary') {
      const { left } = this.rings;
      const share = (left[0]! + left[1]! + left[2]!) / (3 * Math.round(this.tuning.segments));
      this.volleyTile.label = this.rings.empty ? 'Rebuild' : 'Elements';
      this.volleyTile.progress = share;
      this.rebuildTile.progress = this.rings.rebuilding ? share : undefined;
      return slot === 'primary' ? this.volleyTile : this.rebuildTile;
    }
    return slot === 'd1' || slot === 'd2' || slot === 'd3' ? this.disabled : null;
  }

  /** The keys do different things up here. */
  hint(action: HintAction): string | null {
    if (this.left === null) return null;
    return action === 'jump' ? 'Fly up' : action === 'slide' ? 'Fly down' : '—';
  }

  private readonly shifted = { shoulder: 0, up: 0 };

  /** Well over the shoulder, so the streams are seen from the side and where they land is clear. */
  cameraShift(): Readonly<{ shoulder: number; up: number }> | null {
    if (this.left === null) return null;
    this.shifted.shoulder = this.tuning.avatarShoulder;
    this.shifted.up = this.tuning.avatarLift;
    return this.shifted;
  }

  cameraScale(): number | null {
    return this.left === null ? null : this.tuning.avatarCamera;
  }

  status(): Readonly<AbilityStatus> {
    this.shown.active = this.left !== null;
    this.shown.timer = this.left ?? undefined;
    this.shown.cooldown = this.cooldown.share;
    return this.shown;
  }

  present(ctx: PresentContext, frameDt: number): void {
    const t = this.tuning;
    from.copy(ctx.presenter.root.position).y += this.context.self.height / 2;
    const risen = this.left === null ? null : t.riseTime > 0 ? 1 - this.rise.left / t.riseTime : 1;
    this.shots.present(this.context.projectiles, this.kinds, ctx.alpha, frameDt);
    this.view.update(this.rings, t, from, ctx.presenter.root.rotation.y, this.time, risen, frameDt);
  }

  reset(): void {
    if (this.left !== null) this.leave(this.context);
    this.grown = false;
    this.view.reset();
    this.shots.reset();
    this.cooldown.start(0);
  }

  dispose(): void {
    this.view.dispose();
    this.shots.dispose();
  }

  private start(ctx: AbilityContext): void {
    const t = this.tuning;
    this.left = t.avatarDuration;
    this.rise.left = t.riseTime;
    this.time = 0;
    this.rings.fill();
    this.holding = null;
    this.fired = 0;
    // Whatever she was casting or carrying ends here.
    ctx.gate.cancelAll();
    ctx.gate.begin('avatar');
    selection(ctx).suspended = true;
    for (const slot of TAKEN) ctx.buttons.claim(slot);
    const { body } = ctx.def;
    this.grown = ctx.motor.resizeBody({
      radius: body.radius * t.avatarGrow, standingHeight: body.standingHeight * t.avatarGrow,
      lowHeight: body.lowHeight * t.avatarGrow,
    });
    ctx.motor.requestState(FLIGHT_ID);
    ctx.events.emit('ability:used', { ability: AVATAR_ID, variant: 'start', duration: this.grown ? t.avatarGrow : 1 });
  }

  /** The ball bursts, shoving those near without hurting them. */
  private end(ctx: AbilityContext): void {
    const t = this.tuning;
    const at = ctx.self.position;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      away.copy(c.position).sub(at);
      if (away.length() - c.radius > t.endRadius) continue;
      away.y = Math.max(0.5, away.y);
      ctx.combat.push(c, away.normalize(), t.endPush);
    }
    this.cooldown.start(t.avatarCooldown);
    this.leave(ctx);
    ctx.motor.requestState('air', { powered: true });
  }

  private leave(ctx: AbilityContext): void {
    this.left = null;
    this.rise.left = 0;
    ctx.gate.end('avatar');
    if (this.grown && ctx.motor.resizeBody(null)) this.grown = false;
    selection(ctx).suspended = false;
    ctx.events.emit('ability:used', { ability: AVATAR_ID, variant: 'end' });
  }

  private shoot(ctx: AbilityContext, ring: number): void {
    const yaw = ctx.self.facingYaw;
    const [across, rise] = MUZZLE[ring]!;
    const out = this.tuning.ballRadius * 0.6;
    from.copy(ctx.self.position);
    from.x += Math.cos(yaw) * across - Math.sin(yaw) * out;
    from.z += -Math.sin(yaw) * across - Math.cos(yaw) * out;
    from.y += ctx.self.height / 2 + rise;
    dir.copy(ctx.aim.point).sub(from);
    if (dir.dot(ctx.aim.dir) <= 0) dir.copy(ctx.aim.dir);
    ctx.projectiles.spawn(this.kinds[ring]!, from, dir.normalize().multiplyScalar(SPEED[ring]!), ctx.self.id);
  }
}
