import { Vector3 } from 'three';
import { facingDirection } from '../../../../movement/states/common';
import type { AbilityContext } from '../../../types';
import type { Duo } from '../../duo/Duo';

const _ahead = new Vector3();
type Way = Readonly<Vector3>;

/** Where F or J stands, whoever leads. */
export const feetOf = (ctx: AbilityContext, duo: Duo, j: boolean): Vector3 =>
  j === duo.jLeads ? ctx.self.position : duo.partner.position;

function ahead(ctx: AbilityContext, duo: Duo, j: boolean, forward: Way, distance: number, out: Vector3): Vector3 {
  if (j === duo.jLeads) _ahead.copy(forward);
  else facingDirection(duo.partner.yaw, _ahead);
  return out.copy(feetOf(ctx, duo, j)).addScaledVector(_ahead, distance);
}

/** The spot `distance` in front of F, whoever leads. `forward`: the leader's aim. */
export const aheadOfF = (ctx: AbilityContext, duo: Duo, forward: Way, distance: number, out: Vector3): Vector3 =>
  ahead(ctx, duo, false, forward, distance, out);

export const aheadOfJ = (ctx: AbilityContext, duo: Duo, forward: Way, distance: number, out: Vector3): Vector3 =>
  ahead(ctx, duo, true, forward, distance, out);
