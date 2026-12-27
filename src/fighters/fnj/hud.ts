// What the HUD says and the colours it wears (docs/characters/f-and-j.md §16).
import type { FighterUi, LiveHudTheme } from '../types';
import type { PairId } from './arsenal/pairs';

const SKY = '#49dbff', GOLD = '#ffcb39';

export const F_UI: FighterUi = {
  accent: SKY, accent2: GOLD, decor: null,
  portrait: { height: 1.54, distance: 2.48, background: '#146c90', customPose: true },
};
export const SUIT_UI: FighterUi = {
  accent: GOLD, accent2: '#ff8a3d', decor: null, portrait: { height: 1.5, distance: 3.1, background: '#8a4a0c' },
};
export const BLUE_UI: FighterUi = {
  accent: '#4a9dff', accent2: '#2a5fd0', decor: null, portrait: { height: 1.12, distance: 2.75, background: '#0c2c66', customPose: true },
};

/** The accent follows whoever leads, without rebuilding anything: 1 is pressed mid-combo. */
export const THEMES = {
  f: { key: 'fnj-f', accent: SKY },
  j: { key: 'fnj-j', accent: GOLD },
  suit: { key: 'fnj-suit', accent: SUIT_UI.accent },
  blue: { key: 'fnj-blue', accent: BLUE_UI.accent },
} satisfies Record<string, LiveHudTheme>;

/** F's swing with each sword. (The mouse's captions have room for one word.) */
export const SWINGS: Record<PairId, string> = { grass: 'Whip', night: 'Slash', demon: 'Hack' };

/** RMB: at rest, and with it held, what letting go does. */
export const HEAVIES = {
  f: { grass: ['Snare', 'Release'], night: ['Haste', 'Haste'], demon: ['Cleave', 'Release'] },
  j: { grass: ['Ball', 'Throw'], night: ['Hammer', 'Hammer'], demon: ['Bat', 'Swing'] },
} as const satisfies Record<string, Record<PairId, readonly [string, string]>>;

/** 2 right after J's own blow sends F after whoever it hit: with the grass whip, or the demon sword. */
export const CHASES: Record<PairId, string> = { grass: 'Catch!', night: 'Swap!', demon: 'Cut!' };
