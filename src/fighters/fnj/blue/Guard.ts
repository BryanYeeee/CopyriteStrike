// F while J is off in Blue Form (§14): he drops to the floor, stays there, and faces whoever is near.
// He has no capsule, so nothing can hurt him.
import { Vector3 } from 'three';
import { yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import type { PartnerBody } from '../duo/PartnerBody';

const STEP = 0.4;
/** With no floor this far down (m) he stays where he is. */
const DEEP = 80;
const DOWN = new Vector3(0, -1, 0);
const _from = new Vector3();
const _hit = createHit();

export class Guard {
  readonly feet = new Vector3();
  yaw = 0;
  private falling = 0;

  start(partner: Readonly<PartnerBody>): void {
    this.feet.copy(partner.position);
    this.yaw = partner.yaw;
    this.falling = 0;
  }

  update(ctx: AbilityContext, partner: PartnerBody, dt: number): void {
    const { feet } = this;
    _from.copy(feet).y += STEP;
    this.falling += ctx.movement.air.gravity * dt;
    if (!ctx.physics.raycast(_from, DOWN, DEEP, SOLIDS, _hit)) this.falling = 0;
    else {
      const floor = _from.y - _hit.distance;
      feet.y = Math.max(floor, feet.y - this.falling * dt);
      if (feet.y - floor < 1e-3) this.falling = 0;
    }
    partner.place(feet, this.yaw);
  }

  face(at: Readonly<Vector3>): void {
    const x = at.x - this.feet.x, z = at.z - this.feet.z;
    if (Math.hypot(x, z) > 1e-3) this.yaw = yawFromDirection(x, z);
  }
}
