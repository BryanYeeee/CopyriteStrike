// Capsule, velocity, ground probe and collision normals (docs/tuning-and-debug.md §9).
import { Vector3 } from 'three';
import type { Fighter } from '../fighters/createFighter';
import type { MotorSnapshot } from '../movement/types';
import type { DebugDraw } from './DebugDraw';

const VELOCITY_SCALE = 0.1;
const STATE_COLORS: Record<string, number> = {
  ground: 0xffffff, air: 0x55ccff, slide: 0xffaa33, roll: 0xff55cc, airRoll: 0xaa55ff,
};
const OTHER_STATE = 0x2bf0d0;

const _from = new Vector3();
const _to = new Vector3();

export function drawMotorDebug(debug: DebugDraw, fighter: Fighter, snap: MotorSnapshot): void {
  const { motor, intents } = fighter;
  const { radius, standingHeight, lowHeight } = motor.body;
  const height = snap.profile === 'low' ? lowHeight : standingHeight;

  if (debug.on('capsule')) {
    const color = snap.headBlocked ? 0xff3333 : snap.profile === 'low' ? 0xffee33 : 0x44ff66;
    debug.wireCapsule(snap.position, height, radius, color);
  }
  if (debug.on('velocity')) {
    _from.copy(snap.position).y += height * 0.7;
    _to.copy(snap.velocity).multiplyScalar(VELOCITY_SCALE);
    debug.arrow(_from, _to, STATE_COLORS[snap.stateId] ?? OTHER_STATE);
    if (intents.wishMag > 0) debug.arrow(_from, intents.wishDir, 0x888888);
  }
  if (debug.on('groundProbe')) {
    const color = snap.grounded ? 0x44ff66 : 0xff4444;
    _from.copy(snap.position).y += radius;
    _to.copy(snap.position).y -= motor.tuning.collision.groundProbeDistance;
    debug.line(_from, _to, color);
    debug.cross(snap.position, 0.25, color);
    debug.arrow(snap.position, snap.groundNormal, color);
  }
  if (debug.on('collisionNormals')) {
    const { normals, normalCount } = motor.character;
    _from.copy(snap.position).y += height / 2;
    for (let i = 0; i < normalCount; i++) debug.arrow(_from, normals[i]!, 0xff00ff);
  }
}
