// What every part of the pack's sim shares: the fight, its tuning, its quarry and its announcements.
import type { Vector3 } from 'three';
import type { EventBus } from '../../../core/EventBus';
import type { GameEvents } from '../../../core/events';
import type { CombatWorld } from '../../CombatWorld';
import type { CombatTuning } from '../../tuning';
import type { Combatant } from '../../types';
import type { GnasherTuning } from './tuning';

type BurstKind = GameEvents['gnasher:burst']['kind'];

export class PackContext {
  /** Whoever they are after; set at the start of each tick. */
  player!: Combatant;
  private readonly burst: GameEvents['gnasher:burst'] = { kind: 'pop', x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, power: 0, size: 1 };

  constructor(
    readonly combat: CombatWorld,
    readonly events: EventBus<GameEvents>,
    readonly tuning: GnasherTuning,
    readonly combatTuning: CombatTuning,
    readonly random: () => number,
  ) {}

  /** Announces something to see, reusing one payload. */
  show(kind: BurstKind, at: Vector3, dx: number, dy: number, dz: number, power: number, size = this.tuning.size): void {
    const b = this.burst;
    b.kind = kind;
    b.x = at.x;
    b.y = at.y;
    b.z = at.z;
    b.dx = dx;
    b.dy = dy;
    b.dz = dz;
    b.power = power;
    b.size = size;
    this.events.emit('gnasher:burst', b);
  }
}
