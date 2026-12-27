// Which of the pair's moves block which (docs/characters/f-and-j.md §15).
import type { ActionRules } from '../ActionGate';

export const FNJ_RULES: ActionRules = {
  combo: { blocks: [] },
  swap: { blocks: [] },
  heavy: { blocks: ['special', 'forms'], cancels: ['combo'] },
  special: { blocks: '*', cancels: ['combo', 'heavy'] },
  forms: { blocks: '*', cancels: ['combo', 'heavy'] },
};
