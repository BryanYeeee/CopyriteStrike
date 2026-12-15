// No ability starts during these moves; presses there are ignored (docs/spidass-kit.md §1).
const BUSY_STATES: ReadonlySet<string> = new Set([
  'roll', 'airRoll', 'spidass.webZip', 'spidass.webKick',
]);

export const isBusy = (stateId: string): boolean => BUSY_STATES.has(stateId);
