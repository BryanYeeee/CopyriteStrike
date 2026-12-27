import { Vector3 } from 'three';
import { facingDirection } from '../../../../movement/states/common';
import type { AbilityContext } from '../../../types';
import type { Duo } from '../../duo/Duo';

const _ahead = new Vector3();

/** The spot `distance` in front of F, whoever leads. `forward`: the leader's aim. */
export function aheadOfF(
  ctx: AbilityContext, duo: Duo, forward: Readonly<Vector3>, distance: number, out: Vector3,
): Vector3 {
  if (duo.jLeads) facingDirection(duo.partner.yaw, _ahead);
  else _ahead.copy(forward);
  return out.copy(duo.jLeads ? duo.partner.position : ctx.self.position).addScaledVector(_ahead, distance);
}
