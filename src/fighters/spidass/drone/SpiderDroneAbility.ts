// 3: launch a drone to swing from; again calls it back above you (docs/spidass-kit.md §8).
import type { ButtonState } from '../../../input/actions';
import type { Anchor } from '../../../world/AnchorRegistry';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { isBusy } from '../busy';
import { Cooldown } from '../cooldown';
import { handPoint } from '../hands';
import { Drone } from './Drone';
import { DroneView } from './DroneView';
import { spiderDroneSection, type SpiderDroneTuning } from './tuning';

export const DRONE_ID = 'spidass.spiderDrone';

export class SpiderDroneAbility implements AbilityModule {
  readonly id = DRONE_ID;
  private tuning!: SpiderDroneTuning;
  private readonly view = new DroneView();
  private drone: Drone | null = null;
  private anchor: Anchor | null = null;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Drone', cooldown: 0, active: false };

  get visual() {
    return this.view.root;
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(spiderDroneSection, { owner: ctx.def.id });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    if (button.pressed && this.cooldown.ready && !isBusy(ctx.motor.snapshot.stateId)) {
      this.call(ctx);
    }
    // A web on it holds it still, so the swing has a steady point.
    const { attachPoint } = ctx.motor.snapshot;
    const held = this.tuning.droneHoldStill && !!this.anchor && !!attachPoint &&
      attachPoint.distanceToSquared(this.anchor.position) < 1e-4;
    if (!held) this.drone?.tick(dt);
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = !!this.drone;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  present(_: PresentContext, frameDt: number): void {
    if (this.anchor) this.view.update(this.anchor.position, frameDt);
  }

  dispose(): void {
    this.view.dispose();
  }

  private call(ctx: AbilityContext): void {
    const { position, facingYaw } = ctx.motor.snapshot;
    this.cooldown.start(this.tuning.cooldown);
    if (!this.drone) {
      this.anchor = ctx.anchors.addDynamic('drone');
      handPoint(position, facingYaw, ctx.def.body.standingHeight, 'L', this.anchor.position);
      this.drone = new Drone(this.anchor.position, this.tuning);
    }
    this.drone.call(position);
    ctx.events.emit('ability:used', { ability: DRONE_ID, hand: 'L' });
  }
}
