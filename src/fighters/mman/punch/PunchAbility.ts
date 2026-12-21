// LMB punch combo (docs/characters/m-man.md §7). Inert until T109.
import { InertAbility } from '../InertAbility';

export class PunchAbility extends InertAbility {
  constructor() { super('mman.punch', 'Punch'); }
}
