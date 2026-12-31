// The blade on the tail: sweeps from side to side across the sand all the time. Sim only.
import { MathUtils, Vector3 } from 'three';
import type { CombatWorld } from '../../CombatWorld';
import type { Combatant, HitSpec } from '../../types';
import { BLADE, LENGTH } from './anatomy';
import type { Pose, Spine } from './Spine';
import type { BasiliskTuning } from './tuning';

const TAU = Math.PI * 2;
/** Half its thickness as a weapon (m), and how long before it can cut the same body again (s). */
const EDGE = 1.5, AGAIN = 0.9;
const _root = new Vector3(), _way = new Vector3(), _at = new Vector3(), _dir = new Vector3();

export class TailBlade {
  private spent = 0;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 6, launchAngle: 38 };

  constructor(private readonly spine: Spine, private readonly tuning: BasiliskTuning) {}

  /** Puts its root in `root` and the way it points in `way`. Returns its lean (rad), over into the swing. */
  pose(root: Vector3, way: Vector3, pose: Pose = this.spine.now): number {
    const { spine } = this;
    spine.at(LENGTH, root, pose);
    spine.heading(LENGTH - 2, way, pose).negate().setY(0).normalize();
    const angle = MathUtils.degToRad(this.tuning.tailSwing) * Math.sin(pose.lash);
    const c = Math.cos(angle), s = Math.sin(angle), { x, z } = way;
    way.set(c * x + s * z, 0, c * z - s * x);
    root.y += 0.6 * spine.girth;
    return -0.42 * Math.cos(pose.lash);
  }

  tick(dt: number, victim: Combatant, combat: CombatWorld, id: string): boolean {
    this.spine.now.lash += (TAU / this.tuning.tailTime) * dt;
    this.spent -= dt;
    this.pose(_root, _way);
    if (this.spent > 0 || _root.y < 0) return false;
    // Whether the blade, a flat bar at this height, touches the capsule.
    const { position: p, radius, height } = victim;
    if (_root.y > p.y + height + EDGE || _root.y < p.y - EDGE) return false;
    const dx = p.x - _root.x, dz = p.z - _root.z;
    const along = MathUtils.clamp(dx * _way.x + dz * _way.z, 0, BLADE * this.spine.girth);
    _at.set(_root.x + _way.x * along, p.y + height / 2, _root.z + _way.z * along);
    if (Math.hypot(p.x - _at.x, p.z - _at.z) > radius + EDGE) return false;
    const { spec, tuning } = this;
    spec.damage = tuning.tailDamage;
    spec.baseKnockback = tuning.tailKnockback;
    // Swept the way it is swinging.
    const swing = Math.cos(this.spine.now.lash) >= 0 ? 1 : -1;
    _dir.set(swing * _way.z, 0, -swing * _way.x);
    this.spent = AGAIN;
    combat.dealHit(victim, spec, _dir, id, 'basilisk.tail', _at);
    return true;
  }
}
