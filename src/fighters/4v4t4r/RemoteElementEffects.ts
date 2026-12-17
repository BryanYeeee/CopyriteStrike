import { Group } from 'three';
import type { PresentContext, PresenterContext, RemoteAbilityEffects } from '../types';
import { attackSection, defenseSection } from './tuning';
import { ElementCurtain } from './vfx/elementCurtain';
import { FireCast } from './vfx/FireCast';
import { WindCast } from './vfx/WindCast';

export class RemoteElementEffects implements RemoteAbilityEffects {
  readonly root = new Group();
  private readonly fire = new FireCast();
  private readonly wind = new WindCast();
  private readonly ring = new ElementCurtain();
  private readonly off: (() => void)[];
  private readonly attack;
  private readonly defense;
  private element = 'air';
  private lightning = false;
  private chargeTime = 0;
  private charging = false;
  private windRelease?: { radius: number; power: number };
  private ringTime = 0;
  private ringRadius = 0;
  private shockRing = false;

  constructor(ctx: PresenterContext) {
    this.root.add(this.fire.mesh, this.wind.mesh, this.ring.mesh);
    this.attack = ctx.store.register(attackSection, { owner: ctx.def.id });
    this.defense = ctx.store.register(defenseSection, { owner: ctx.def.id });
    this.off = [
      ctx.events.on('ability:charging', ({ ability, active }) => {
        if (ability === '4v4t4r.primary') this.charging = active;
      }),
      ctx.events.on('ability:used', ({ ability, variant, x, y, z, radius, duration, charge }) => {
        switch (ability) {
          case '4v4t4r.element':
            this.element = variant ?? 'air';
            this.lightning = this.charging = false;
            this.chargeTime = 0;
            break;
          case '4v4t4r.technique':
            this.lightning = variant === 'lightning';
            break;
          case '4v4t4r.primary':
            if (variant === 'air' && radius !== undefined) this.windRelease = { radius, power: charge ?? 0 };
            if (variant === 'fire' || variant === 'chargedFire' || variant === 'lightning' || variant === 'chargedLightning') {
              this.fire.launch(variant === 'lightning' || variant === 'chargedLightning', charge ?? 0);
            }
            break;
          case '4v4t4r.secondary':
            if (radius !== undefined && duration !== undefined && x !== undefined && y !== undefined && z !== undefined) {
              this.ring.mesh.position.set(x, y, z);
              this.ringTime = duration;
              this.ringRadius = radius;
              this.shockRing = variant === 'shockRing';
            }
            break;
        }
      }),
    ];
  }

  update(ctx: PresentContext, dt: number): void {
    if (this.windRelease) {
      const { radius, power } = this.windRelease;
      this.wind.launch(radius, 0.35 + 0.65 * power, ctx.snapshot.aimDir, this.attack.windCone * Math.PI / 360);
      this.windRelease = undefined;
    }
    this.chargeTime = this.charging ? this.chargeTime + dt : 0;
    const wind = Math.min(1, this.chargeTime / this.attack.windCharge);
    const fire = Math.min(1, this.chargeTime / this.attack.fullCharge);
    this.wind.update(ctx, dt, this.element === 'air' && this.charging ? wind : undefined);
    this.fire.update(ctx, dt, this.element === 'fire' ? fire : 0, this.lightning);
    if (this.ringTime > 0) {
      this.ringTime = Math.max(0, this.ringTime - dt);
      if (this.ringTime === 0) this.ring.reset();
      else this.ring.update(dt, this.ringTime, this.ringRadius, this.defense.ringWidth, this.defense.ringHeight, this.shockRing);
    }
  }

  dispose(): void {
    for (const off of this.off) off();
    this.fire.dispose();
    this.wind.dispose();
    this.ring.dispose();
  }
}
