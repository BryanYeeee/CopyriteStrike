// Who is in the match, and which one this browser controls (docs/gui.md §5).
import type { FighterUi } from '../fighters/types';

export interface RosterEntry {
  /** The combatant id that combat:hit and combat:reset name. */
  readonly id: string;
  readonly name: string;
  /** Controlled from this browser. */
  readonly local: boolean;
  /** The card's chip: 'P1', 'TRAINING'. */
  readonly tag: string;
  readonly ui: FighterUi;
  /** A data URL, or null when the snapshot failed. */
  readonly portrait: string | null;
  percent(): number;
  /** Clears `out`, then adds up to 3 short tags. */
  status(out: string[]): void;
}

export class Roster {
  private mine: RosterEntry | null = null;
  private readonly others: RosterEntry[] = [];

  add(entry: RosterEntry): void {
    if (entry.local) this.mine = entry;
    else this.others.push(entry);
  }

  get local(): RosterEntry {
    if (!this.mine) throw new Error('The roster has no local player');
    return this.mine;
  }

  /** Everyone else, in the order they were added. */
  get opponents(): readonly RosterEntry[] {
    return this.others;
  }
}
