// The camera tips down after whatever went that way, keeping its heading.
import { MathUtils } from 'three';
import { yawFromDirection } from '../../movement/states/common';
import type { AbilityContext } from '../types';

/** `degrees` below level over `time`; a view already steeper stays. */
export function lookDown(ctx: AbilityContext, degrees: number, time: number): void {
  const look = ctx.intents.cameraForward;
  ctx.events.emit('camera:lookTurn', {
    yaw: yawFromDirection(look.x, look.z),
    pitch: Math.min(Math.asin(MathUtils.clamp(look.y, -1, 1)), -MathUtils.degToRad(degrees)),
    delay: 0, time,
  });
}
