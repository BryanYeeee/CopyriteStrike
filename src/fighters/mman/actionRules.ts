// Which of M-Man's moves block which (docs/characters/m-man.md §13).
// ActionGate reads this table and nothing else decides it.
import type { ActionRules } from '../ActionGate';

export const MMAN_RULES: ActionRules = {
  punch: { blocks: ['music'] }, // a ground or air stroke
  zoom: { blocks: ['punch', 'dodge', 'music'] }, // windup, zoom, drift
  // The flank path: everything but Sky Breaker and Meteor.
  flank: { blocks: ['punch', 'zoom', 'carry', 'laser', 'music', 'charged', 'dodge'] },
  carry: { blocks: ['flank', 'music', 'dodge'] },
  laser: { blocks: ['punch', 'music', 'dodge', 'flank'] },
  meteor: { blocks: '*' }, // windup to the end of the kneel's cancel window
  skyBreaker: { blocks: '*' }, // windup to the end of the flip or spike hold
  music: { blocks: ['punch', 'zoom', 'flank', 'laser', 'meteor', 'skyBreaker', 'dodge'] },
  charged: { blocks: '*' }, // the charged punch's endlag
};
