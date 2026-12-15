// Picks the tether point a swing should take. Pure: line of sight is injected.
import type { Vector3 } from 'three';
import type { Anchor } from './AnchorRegistry';

/** Line-of-sight checks per query, best candidates first. */
export const MAX_LOS_CHECKS = 4;

export interface AnchorRules {
  readonly anchorMaxDistance: number;
  readonly anchorMinDistance: number;
  readonly anchorMinHeightAbove: number;
  /** Degrees from the camera's horizontal forward. */
  readonly anchorMaxAngle: number;
  /** A priority anchor is only taken this close, measured along the ground (m), */
  readonly priorityRange: number;
  /** and this near the crosshair (degrees). */
  readonly priorityAngle: number;
  readonly idealDistance: number;
  readonly weightDistance: number;
  readonly weightAngle: number;
  readonly weightVelocity: number;
}

export interface AnchorQuery {
  /** Where the rope starts. */
  readonly origin: Vector3;
  /** Only x and z are used; needn't be unit length. */
  readonly forward: Vector3;
  readonly velocity: Vector3;
  readonly runSpeed: number;
  /** The crosshair ray; `aimDir` is unit length. */
  readonly aimOrigin: Vector3;
  readonly aimDir: Vector3;
}

const best: (Anchor | null)[] = new Array(MAX_LOS_CHECKS).fill(null);
const bestScore = new Float64Array(MAX_LOS_CHECKS);
const bestDistance = new Float64Array(MAX_LOS_CHECKS);

export function selectAnchor(
  anchors: readonly Anchor[],
  query: AnchorQuery,
  rules: AnchorRules,
  isVisible: (anchor: Anchor, distance: number) => boolean,
): Anchor | null {
  best.fill(null);
  bestScore.fill(-Infinity);

  const { origin, forward, velocity } = query;
  const forwardLength = Math.hypot(forward.x, forward.z) || 1;
  const speed = Math.hypot(velocity.x, velocity.z);
  const maxAngle = (rules.anchorMaxAngle * Math.PI) / 180;
  const momentum = speed > 0.1 ? Math.min(1, speed / query.runSpeed) / speed : 0;

  // A priority anchor wins when you are near it and looking at it, however high it is.
  // Otherwise it isn't a candidate at all.
  for (const anchor of anchors) {
    if (anchor.priority && isPicked(anchor, query, rules) &&
        isVisible(anchor, origin.distanceTo(anchor.position))) {
      return anchor;
    }
  }

  for (const anchor of anchors) {
    if (anchor.priority) continue;
    const dx = anchor.position.x - origin.x;
    const dy = anchor.position.y - origin.y;
    const dz = anchor.position.z - origin.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (distance < rules.anchorMinDistance || distance > rules.anchorMaxDistance) continue;
    if (dy < rules.anchorMinHeightAbove) continue;

    const flat = Math.hypot(dx, dz);
    const hx = flat > 1e-6 ? dx / flat : forward.x / forwardLength;
    const hz = flat > 1e-6 ? dz / flat : forward.z / forwardLength;
    const cos = (hx * forward.x + hz * forward.z) / forwardLength;
    const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (angle > maxAngle) continue;

    const score =
      (-rules.weightDistance * Math.abs(distance - rules.idealDistance)) / rules.idealDistance -
      (rules.weightAngle * angle) / maxAngle +
      rules.weightVelocity * (hx * velocity.x + hz * velocity.z) * momentum;
    insert(anchor, score, distance);
  }

  for (let i = 0; i < MAX_LOS_CHECKS; i++) {
    const anchor = best[i];
    if (anchor && isVisible(anchor, bestDistance[i]!)) return anchor;
  }
  return null;
}

function isPicked(anchor: Anchor, query: AnchorQuery, rules: AnchorRules): boolean {
  const { origin, aimOrigin, aimDir } = query;
  const { x, y, z } = anchor.position;
  if (Math.hypot(x - origin.x, z - origin.z) > rules.priorityRange) return false;
  const dx = x - aimOrigin.x;
  const dy = y - aimOrigin.y;
  const dz = z - aimOrigin.z;
  const along = dx * aimDir.x + dy * aimDir.y + dz * aimDir.z;
  const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return along >= distance * Math.cos((rules.priorityAngle * Math.PI) / 180);
}

/** Keeps the top candidates sorted, best first. */
function insert(anchor: Anchor, score: number, distance: number): void {
  for (let i = 0; i < MAX_LOS_CHECKS; i++) {
    if (score <= bestScore[i]!) continue;
    for (let j = MAX_LOS_CHECKS - 1; j > i; j--) {
      best[j] = best[j - 1]!;
      bestScore[j] = bestScore[j - 1]!;
      bestDistance[j] = bestDistance[j - 1]!;
    }
    best[i] = anchor;
    bestScore[i] = score;
    bestDistance[i] = distance;
    return;
  }
}
