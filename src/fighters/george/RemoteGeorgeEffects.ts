import { Group, Vector3 } from 'three';
import type { Projectile } from '../../combat/Projectiles';
import type { PresentContext, PresenterContext, RemoteAbilityEffects } from '../types';
import { DINO_METEOR_ID, METEOR_ID } from './meteor/MeteorAbility';
import { meteorSection } from './meteor/tuning';
import { OINK_ID } from './oink/OinkAbility';
import { oinkSection } from './oink/tuning';
import { MeteorView } from './vfx/MeteorView';
import { OinkWaves } from './vfx/OinkWaves';

export class RemoteGeorgeEffects implements RemoteAbilityEffects {
  readonly root = new Group();
  private readonly waves = new OinkWaves();
  private readonly meteor = new MeteorView();
  private readonly point = new Vector3();
  private readonly origin = new Vector3();
  private readonly direction = new Vector3();
  private oink = false;
  private falling?: { shot: Projectile; serial: number };
  private readonly off: () => void;
  private readonly oinkTuning;

  constructor(ctx: PresenterContext) {
    this.root.add(this.waves.root, this.meteor.root);
    this.oinkTuning = ctx.store.register(oinkSection, { owner: ctx.def.id });
    const t = ctx.store.register(meteorSection, { owner: ctx.def.id });
    this.off = ctx.events.on('ability:used', ({ ability, variant, x, y, z, radius }) => {
      if (x === undefined || y === undefined || z === undefined) return;
      if (ability === OINK_ID) {
        this.point.set(x, y, z);
        this.oink = true;
      } else if (ability === METEOR_ID && variant === 'impact') {
        this.meteor.burst(this.origin.set(x, y, z), radius ?? t.meteorBlastRadius, t.meteorFragments);
        this.falling = undefined;
      }
    });
  }

  projectile(id: string, shot: Projectile): void {
    if (id === METEOR_ID || id === DINO_METEOR_ID) this.falling = { shot, serial: shot.serial };
  }

  update({ presenter }: PresentContext, dt: number): void {
    if (this.oink) {
      presenter.getSocket('chest', this.origin);
      this.direction.copy(this.point).sub(this.origin);
      const range = this.direction.length();
      if (range > 0) this.waves.fire(this.origin, this.direction.divideScalar(range), range, this.oinkTuning.oinkWaveScale);
      this.oink = false;
    }
    this.waves.update(dt);
    const falling = this.falling;
    const shot = falling?.shot;
    const visible = !!shot && shot.alive && shot.serial === falling.serial;
    this.meteor.update(dt, visible ? shot.kind.radius * 2 : 0, 0, visible, this.origin, shot?.position ?? this.origin);
  }

  dispose(): void {
    this.off();
    this.waves.dispose();
    this.meteor.dispose();
  }
}
