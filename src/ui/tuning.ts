import { bool, defineSection, num, type SectionValues } from '../config/params';

/** The in-play HUD (docs/gui.md §14). */
export const uiSection = defineSection({
  id: 'ui',
  label: 'HUD',
  scope: 'common',
  order: 35,
  collapsed: true,
  params: {
    hudScale: num('HUD scale', 1, 0.6, 1.6, 0.05, '×'),
    hudMargin: num('HUD margin', 24, 0, 80, 1, 'px'),
    dangerPercentFull: num('Danger bar full at', 150, 50, 300, 5, '%'),
    showClock: bool('Show clock', true),
    showControls: bool('Show keys and mouse', true),
  },
});

export type UiTuning = SectionValues<typeof uiSection>;
