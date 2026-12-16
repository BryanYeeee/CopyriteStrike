import { num, type SectionValues } from '../../../config/params';

export const stanceSection = {
  id: 'stance', label: 'Stances', scope: 'fighter', order: 39, collapsed: false,
  params: {
    stanceDuration: num('Stance lasts', 18, 1, 30, 0.5, 's'),
    stanceCooldown: num('Stance cooldown', 10, 0, 60, 0.5, 's'),
    airGravity: num('Tailwind gravity', 0.6, 0.1, 1, 0.05, '×'),
    airFall: num('Tailwind fall speed', 0.55, 0.1, 1, 0.05, '×'),
    airControl: num('Tailwind air acceleration', 1.3, 1, 3, 0.05, '×'),
    airFuel: num('Tailwind jet fuel', 1.5, 1, 3, 0.05, '×'),
    earthGravity: num('Armour falling gravity', 1.6, 1, 4, 0.05, '×'),
    earthFall: num('Armour fall speed', 1.4, 1, 3, 0.05, '×'),
    armourFlight: num('Armour flight speed', 0.45, 0.1, 1, 0.05, '×'),
    impactMinSpeed: num('Impact needs', 5, 0, 40, 0.5, 'm/s'),
    impactRadiusMin: num('Impact radius, smallest', 2.5, 0.5, 12, 0.25, 'm'),
    impactRadiusMax: num('Impact radius, biggest', 6, 0.5, 20, 0.25, 'm'),
    impactDamageMin: num('Impact damage, smallest', 4, 0, 20, 0.5, '%'),
    impactDamageMax: num('Impact damage, biggest', 10, 0, 30, 0.5, '%'),
  },
} as const;
export type StanceTuning = SectionValues<typeof stanceSection>;
