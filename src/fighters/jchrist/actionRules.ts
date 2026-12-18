// Which of J Christ's hand and prop moves block which (docs/characters/j-christ.md §3). Entries are
// added with each move; ActionGate reads this table, and nothing else decides it.
import type { ActionRules } from '../ActionGate';

export const JCHRIST_RULES: ActionRules = {
  breakdance: { blocks: '*' },
  sword: { blocks: ['book', 'flask', 'breakdance', 'surf'] },
  ascend: { blocks: ['book', 'flask', 'breakdance', 'surf'] },
  surfMount: { blocks: ['book', 'flask', 'ascend', 'breakdance'] },
  surfing: { blocks: ['ascend', 'breakdance'] },
  bookOut: { blocks: [] },
  // Unused until their tasks: the sword's three specials, and the Water to Wine toss.
  swordSpecial: { blocks: '*' },
  toggle: { blocks: ['flask'] },
};
