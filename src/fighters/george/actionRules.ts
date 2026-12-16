// Which of George's hand and mouth moves block which (docs/characters/george-pig.md §12).
// Entries arrive with each move; ActionGate reads this table and nothing else decides it.
import type { ActionRules } from '../ActionGate';

export const GEORGE_RULES: ActionRules = {
  mud: { blocks: ['cry', 'meteor', 'dino'] }, // the scoop
  oink: { blocks: ['mud', 'cry', 'meteor', 'dino'], cancels: ['mud'] }, // its recovery
  cry: { blocks: ['mud', 'oink', 'dash', 'meteor', 'dino', 'dinoAttack', 'dinoRoar'] }, // the cast
  dash: { blocks: '*', cancels: ['mud'] }, // flip or puff, and jet
  meteor: { blocks: ['mud', 'oink', 'cry', 'dash', 'dino', 'dinoAttack', 'dinoRoar'] }, // the cast, to the slam
  dinoAttack: { blocks: ['dinoRoar', 'cry', 'dash', 'meteor'] }, // a step's startup and active
  dinoRoar: { blocks: ['dinoAttack', 'cry', 'dash', 'meteor'] },
};
