import { Group, Quaternion, Vector3 } from 'three';
import type { Projectile } from '../../combat/Projectiles';
import type { PresentContext, PresenterContext, RemoteAbilityEffects } from '../types';
import { FLASK_ID, MAX_FLYING } from './flask/FlaskAbility';
import { holyWaterSection, wineSection } from './flask/tuning';
import { FlaskProp } from './props';
import { Splash } from './vfx/Splash';

const UP = new Vector3(0, 1, 0);
const TUMBLE_RATE = Math.PI * 3;

export class RemoteFlaskEffects implements RemoteAbilityEffects {
  readonly root = new Group();
  private readonly splash: Splash;
  private readonly off: () => void;
  private readonly flasks: { prop: FlaskProp; shot: Projectile; serial: number }[] = [];
  private readonly position = new Vector3();
  private readonly axis = new Vector3();
  private readonly rotation = new Quaternion();

  constructor(ctx: PresenterContext) {
    const owner = ctx.def.id;
    this.splash = new Splash(ctx.store.register(holyWaterSection, { owner }), ctx.store.register(wineSection, { owner }));
    this.root.add(this.splash.root);
    this.off = ctx.events.on('ability:used', ({ ability, variant, x, y, z }) => {
      if (ability !== FLASK_ID || x === undefined || y === undefined || z === undefined) return;
      if (!variant?.startsWith('splash')) return;
      this.splash.burst(variant.startsWith('splashWine') ? 'wine' : 'holy', x, y, z, variant.endsWith('Air'));
    });
  }

  projectile(id: string, shot: Projectile): void {
    if (id !== 'flaskHoly' && id !== 'flaskWine') return;
    let free = this.flasks.find((f) => !f.shot.alive || f.shot.serial !== f.serial);
    if (!free) {
      if (this.flasks.length === MAX_FLYING) return;
      free = { prop: new FlaskProp(), shot, serial: shot.serial };
      this.flasks.push(free);
      this.root.add(free.prop.prop.root);
    }
    free.shot = shot;
    free.serial = shot.serial;
    free.prop.setMode(id === 'flaskWine' ? 'wine' : 'holy');
    free.prop.update(0.3);
    free.prop.prop.show();
  }

  update({ alpha }: PresentContext, dt: number): void {
    this.splash.update(dt);
    for (const { prop, shot, serial } of this.flasks) {
      if (shot.alive && shot.serial === serial) {
        this.position.lerpVectors(shot.previous, shot.position, alpha);
        this.axis.crossVectors(shot.velocity, UP);
        if (this.axis.lengthSq() < 1e-6) this.axis.set(1, 0, 0);
        this.rotation.setFromAxisAngle(this.axis.normalize(), shot.age * TUMBLE_RATE);
        prop.prop.place(this.position, this.rotation);
      } else prop.prop.hide();
      prop.prop.update(dt);
    }
  }

  dispose(): void {
    this.off();
    this.splash.dispose();
    for (const { prop } of this.flasks) prop.dispose();
  }
}
