// RMB zoom, flank and carry (docs/characters/m-man.md §8). Inert until T111.
import { InertAbility } from '../InertAbility';

export class ZoomAbility extends InertAbility {
  constructor() { super('mman.zoom', 'Zoom'); }
}
