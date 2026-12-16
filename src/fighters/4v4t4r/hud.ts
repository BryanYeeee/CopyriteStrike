import type { HudDecor } from '../types';
import './hud.css';
import { CORNER_ART, PANEL_ART } from './hudArt';

const air = '<path class="b av-air" d="M0 2h100M0 6h100m-84-5 2 6m25-6 2 6m25-6 2 6m17-6 2 6"/>';
const fire = '<path class="b av-fire" d="M0 1h100M0 7h100M8 4h84"/>';
const water = '<path class="b av-water" d="M0 4q5-4 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0"/>';
const earth = '<path class="b av-earth" d="m0 3 14-2 13 4 9-2 10 4 20-5 10 3 12-4 12 2"/>';
const gem = (x: number, element: string) => `<path class="av-state av-gem-${element}" d="m${x} 0 3 4-3 4-3-4z"/>`;
const state = '<path class="b av-state av-rail" d="M0 2h100M0 6h100"/>'
  + gem(20, 'air') + gem(40, 'water') + gem(60, 'earth') + gem(80, 'fire');
export const AVATAR_DECOR: HudDecor = {
  corner: CORNER_ART + '<path class="a" d="M5 110V11l6-6h99M12 75V20l8-8h55"/><path class="b" d="M20 54V27l7-7h27m-34 0 11 11-11 11L9 31z"/>',
  edge: air + fire + water + earth + state,
  node: '<path class="b" d="m7 1 6 6-6 6-6-6z"/><path class="a" d="m7 4 3 3-3 3-3-3z"/>',
  panel: PANEL_ART + '<path class="b" d="M4 28V9l5-5h19m-16 2v5l-5 5H3"/><path class="a" d="M7 31v-8l16-16h8"/>',
  portraitFrame: '<path class="b" d="M8 37V12l5-5h28m51 56v25l-5 5H59"/>',
  meterCap: '<path class="b" d="M0 6h32l24 12-23 16H0"/><path class="a" d="m38 19 7-5 7 5-7 5z"/>',
};
