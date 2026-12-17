import { Group } from 'three';
import type { Projectile } from '../../combat/Projectiles';
import type { GameEvents } from '../../core/events';
import type { PresentContext, PresenterContext, RemoteAbilityEffects } from '../types';
import { SLASH_KIND } from './air/SlashMove';
import { SlashView } from './air/SlashView';
import { ElementCurtain } from './vfx/elementCurtain';

type Ring = GameEvents['ability:ring'];

export class RemoteElementEffects implements RemoteAbilityEffects {
  readonly root = new Group();
  private readonly slashes = new SlashView();
  private readonly blades = new Map<Projectile, number>();
  private readonly curtain = new ElementCurtain();
  private readonly off: () => void;
  private ring: Ring | null = null;
  private age = 0;
  private slashKind = SLASH_KIND;

  constructor(ctx: PresenterContext) {
    this.root.add(this.slashes.root, this.curtain.mesh);
    this.off = ctx.events.on('ability:ring', (ring) => {
      this.ring = ring;
      this.age = 0;
      this.curtain.reset();
      this.curtain.mesh.position.set(ring.x, ring.y, ring.z);
    });
  }

  projectile(id: string, shot: Projectile): void {
    if (id === SLASH_KIND) {
      this.blades.set(shot, shot.serial);
      this.slashKind = shot.kind.id;
    }
  }

  update(_ctx: PresentContext, dt: number): void {
    for (const [shot, serial] of this.blades) {
      if (!shot.alive || shot.serial !== serial) this.blades.delete(shot);
    }
    this.slashes.updateShots(this.blades.keys(), this.slashKind);

    const ring = this.ring;
    if (!ring) return;
    this.age += dt;
    const reach = ring.start + (ring.reach - ring.start) * Math.min(1, this.age / ring.duration);
    if (this.age >= ring.duration || (ring.limit !== undefined && reach >= ring.limit)) {
      this.ring = null;
      this.curtain.reset();
      return;
    }
    this.curtain.update(dt, ring.duration - this.age, reach - ring.width / 2,
      ring.width, ring.height, false, ring.grain);
  }

  dispose(): void {
    this.off();
    this.slashes.dispose();
    this.curtain.dispose();
  }
}
