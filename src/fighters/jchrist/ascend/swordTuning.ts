import { defineSection, num, type SectionValues } from '../../../config/params';

/** The Holy Sword's own numbers (docs/characters/j-christ.md §9.9). Later tasks add to it. */
export const swordSection = defineSection({
  id: 'sword', label: 'Holy Sword (4)', scope: 'fighter', order: 55, collapsed: false,
  params: {
    swordScale: num('Sword scale', 1.5, 1, 3, 0.05, '×', { hint: 'Looks only' }),
  },
});

export type SwordTuning = SectionValues<typeof swordSection>;
