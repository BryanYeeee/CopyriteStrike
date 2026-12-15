// Which of J Christ's hand and prop moves block which (docs/j-christ-kit.md §3). Entries are
// added with each move; ActionGate reads this table, and nothing else decides it.
import type { ActionRules } from '../ActionGate';

export const JCHRIST_RULES: ActionRules = {
  breakdance: { blocks: '*' },
  ascend: { blocks: ['book', 'flask', 'breakdance', 'surf'] },
  bookOut: { blocks: ['breakdance'] },
  flaskOut: { blocks: ['flask'] },
};
