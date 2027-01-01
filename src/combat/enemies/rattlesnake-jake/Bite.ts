// His fangs at the end of a charge, or a bump from a head that is only passing by. Sim only.
import { Vector3 } from 'three';
import { clamp } from '../../../core/math';
import type { CombatWorld } from '../../CombatWorld';
import type { Combatant, HitSpec } from '../../types';
import { HEAD, MOUTH } from './anatomy';
import type { Spine } from './Spine';
import type { RattlesnakeJakeTuning } from './tuning';

const _head = new Vector3(), _way = new Vector3(), _at = new Vector3(), _dir = new Vector3();

export class Bite {
  /** Seconds until his head can hurt them again. */
  wait = 0;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 8, launchAngle: 40 };

  constructor(
    private readonly combat: CombatWorld, private readonly spine: Spine, private readonly tuning: RattlesnakeJakeTuning,
    private readonly source: string, private readonly onBite: (at: Vector3) => void,
  ) {}

  tryHit(player: Combatant, rushing: boolean): void {
    if (this.wait > 0) return;
    const t = this.tuning, { spec } = this, { position: p, radius, height } = player;
    this.spine.at(0, _head);
    this.spine.heading(0, _way);
    // His mouth when it is open; otherwise his chin.
    _head.y -= HEAD * t.girth * (rushing ? MOUTH : 0.45);
    if (rushing) _head.addScaledVector(_way, HEAD * t.girth * 0.55);
    _at.set(p.x, clamp(_head.y, p.y + radius, p.y + height - radius), p.z);
    if (_at.distanceTo(_head) > HEAD * t.girth * 0.74 + radius) return;
    this.wait = rushing ? 1.4 : 1;
    // Knocked along with a rush, out of the way of anything slower.
    _dir.subVectors(_at, _head).setY(0).normalize().addScaledVector(_way, rushing ? 1.3 : 0.4).setY(0);
    spec.damage = rushing ? t.biteDamage : t.nudgeDamage;
    spec.baseKnockback = rushing ? t.biteKnockback : 15;
    this.combat.dealHit(player, spec, _dir.normalize(), this.source, rushing ? 'jake.bite' : 'jake.bump', _at);
    if (rushing) this.onBite(_at);
  }
}
