// 3: launch a drone to swing from; again calls it back above you (docs/spidass-kit.md §8).
import { Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import { Layer } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { Anchor } from '../../../world/AnchorRegistry';
import type {
  AbilityContext, AbilityModule, AbilityStatus, HintAction, PresentContext,
} from '../../types';
import { SPIDASS_ICONS } from '../icons';
import { isBusy } from '../busy';
import { Cooldown } from '../cooldown';
import { handPoint } from '../hands';
import { Drone } from './Drone';
import { DroneView } from './DroneView';
import { spiderDroneSection, type SpiderDroneTuning } from './tuning';

export const DRONE_ID = 'spidass.spiderDrone';

const DOWN = new Vector3(0, -1, 0);
const _move = new Vector3();

export class SpiderDroneAbility implements AbilityModule {
  readonly id = DRONE_ID;
  private tuning!: SpiderDroneTuning;
  private view!: DroneView;
  private readonly ground = createHit();
  private drone: Drone | null = null;
  private anchor: Anchor | null = null;
  private anchors!: AbilityContext['anchors'];
  private readonly cooldown = new Cooldown();
  readonly icon = SPIDASS_ICONS.spiderDrone;
  private readonly shown: AbilityStatus = { label: 'Drone', cooldown: 0, active: false };

  get visual() {
    return this.view.root;
  }

  init(ctx: AbilityContext): void {
    this.anchors = ctx.anchors;
    this.tuning = ctx.tuning.register(spiderDroneSection, { owner: ctx.def.id });
    this.view = new DroneView(this.tuning);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    // Webbed to it, the movement keys fly it; zipping to it, it holds still to be reached.
    const use = this.anchor?.use;
    if (button.pressed && !use && this.cooldown.ready && !isBusy(ctx.motor.snapshot.stateId)) {
      this.call(ctx);
    }
    if (use === 'swing') this.fly(ctx, dt);
    else if (!use) this.drone?.tick(dt);
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = !!this.drone;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  hint(action: HintAction): string | null {
    return action === 'slide' && this.anchor?.use === 'swing' ? 'Sink' : null;
  }

  statusTag(): string | null {
    return this.drone ? 'DRONE' : null;
  }

  present(_: PresentContext, frameDt: number): void {
    if (this.anchor) this.view.update(this.anchor.position, frameDt);
  }

  dispose(): void {
    if (this.anchor) this.anchors.remove(this.anchor);
    this.view.dispose();
  }

  private fly(ctx: AbilityContext, dt: number): void {
    const { wishDir, wishMag, jumpHeld, slideHeld } = ctx.intents;
    _move.copy(wishDir).multiplyScalar(wishMag);
    this.drone!.drive(_move, Number(jumpHeld) - Number(slideHeld), dt);
    const at = this.anchor!.position;
    const lowest = this.tuning.droneMinHeight;
    if (ctx.physics.raycast(at, DOWN, lowest, Layer.WORLD, this.ground)) {
      at.y += lowest - this.ground.distance;
    }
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
