// Which of her moves block which (docs/characters/4v4t4r.md §14). Entries are added with each move.
import type { ActionRules } from '../ActionGate';

export const FOUR_AVATAR_RULES: ActionRules = {
  bloodCast: { blocks: ['primary', 'secondary', 'lightningWindup'] },
  inhale: { blocks: ['primary'] },
  avatar: { blocks: ['element', 'technique', 'stance'], cancels: ['wallCarry'] },
  clap: { blocks: ['primary'] },
  wallCarry: { blocks: ['clap', 'inhale'] },
  lightningWindup: { blocks: ['primary', 'secondary', 'bloodbend', 'stance'] },
};
