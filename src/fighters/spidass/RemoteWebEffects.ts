import { Group, Vector3 } from 'three';
import { Shockwave } from '../../vfx/Shockwave';
import { ShockWeb } from '../../vfx/ShockWeb';
import type { VfxTuning } from '../../vfx/tuning';
import type { PresentContext, PresenterContext, RemoteAbilityEffects } from '../types';
import { CONCUSSIVE_ID } from './concussive/ConcussiveBlastAbility';
import { ELECTRIC_ID } from './electricWeb/ElectricWebAbility';
import { Tether } from './webSwing/Tether';

export class RemoteWebEffects implements RemoteAbilityEffects {
  readonly root = new Group();
  private readonly web: ShockWeb;
  private readonly wave: Shockwave;
  private readonly tether = new Tether();
  private readonly hand = new Vector3();
  private readonly end = new Vector3();
  private readonly off: () => void;

  constructor(ctx: PresenterContext, vfx: VfxTuning) {
    this.web = new ShockWeb(vfx);
    this.wave = new Shockwave(vfx);
    this.root.add(this.web.root, this.wave.mesh, this.tether.mesh);
    this.off = ctx.events.on('ability:used', ({ ability, x, y, z, radius, duration }) => {
      if (x === undefined || y === undefined || z === undefined) return;
      if (ability === ELECTRIC_ID && duration !== undefined) {
        this.end.set(x, y, z);
        this.web.cast(duration);
      }
      if (ability === CONCUSSIVE_ID && radius !== undefined) this.wave.burst(this.endOfBurst.set(x, y, z), radius);
    });
  }

  private readonly endOfBurst = new Vector3();

  update({ presenter, snapshot }: PresentContext, dt: number): void {
    const point = snapshot.attachPoint;
    if (point || this.web.visible) presenter.getSocket('handR', this.hand);
    if (point) this.tether.show(this.hand, point);
    else this.tether.hide();
    if (this.web.visible) this.web.update(this.hand, this.end, dt);
    this.wave.update(dt);
  }

  dispose(): void {
    this.off();
    this.web.dispose();
    this.wave.dispose();
    this.tether.dispose();
  }
}
