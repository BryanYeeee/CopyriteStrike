import { describe, expect, it } from 'vitest';
import { Roster, type RosterEntry } from './roster';

const entry = (id: string, local: boolean): RosterEntry => ({
  id,
  name: id,
  local,
  tag: local ? 'P1' : 'TRAINING',
  ui: { accent: '#fff', accent2: '#fff', decor: null, portrait: { height: 1, distance: 1 } },
  portrait: null,
  percent: () => 0,
  status: (out) => { out.length = 0; },
});

describe('roster', () => {
  it('splits the local player from the opponents, in the order added', () => {
    const roster = new Roster();
    for (const e of [entry('a', false), entry('me', true), entry('b', false)]) roster.add(e);
    expect(roster.local.id).toBe('me');
    expect(roster.opponents.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('throws when nobody is local', () => {
    const roster = new Roster();
    roster.add(entry('a', false));
    expect(() => roster.local).toThrow();
  });
});
