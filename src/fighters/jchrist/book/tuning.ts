import { defineSection, num, type SectionValues } from '../../../config/params';

export const bookSection = defineSection({
  id: 'book', label: 'Book (LMB)', scope: 'fighter', order: 50, collapsed: false,
  params: {
    bookSpeed: num('Throw speed', 22, 3, 60, 0.5, 'm/s'),
    bookCurve: num('Curve', 70, -360, 360, 5, 'deg/s', { hint: 'Positive curves left' }),
    bookOutTime: num('Outward time', 0.65, 0.1, 3, 0.05, 's'),
    bookMaxScale: num('Max size', 3.5, 1, 6, 0.1, '×'),
    bookGrowTime: num('Grow time', 0.45, 0.05, 2, 0.05, 's'),
    bookRadius: num('Hit radius', 0.25, 0.05, 1, 0.05, 'm', { hint: 'At size 1' }),
    bookReturnSpeed: num('Return speed', 26, 3, 80, 0.5, 'm/s'),
    bookReturnTurn: num('Return turn rate', 300, 30, 1080, 10, 'deg/s'),
    bookReturnTime: num('Speed-up after', 2.5, 0.5, 10, 0.1, 's', { hint: 'Then doubles each second' }),
    bookShrinkDistance: num('Shrink distance', 6, 1, 20, 0.5, 'm'),
    bookCatchRadius: num('Catch radius', 0.9, 0.2, 3, 0.05, 'm'),
    bookDamage: num('Damage out', 7, 0, 30, 0.5, '%'),
    bookReturnDamage: num('Damage back', 4, 0, 30, 0.5, '%'),
    bookBaseKnockback: num('Knockback', 9, 0, 30, 0.5, 'm/s'),
    bookKnockbackGrowth: num('Knockback growth', 0.9, 0, 60, 0.1, 'm/s'),
    bookLaunchAngle: num('Launch angle', 35, 0, 90, 1, 'deg'),
    bookSpin: num('Spin', 3, 0, 10, 0.1, 'rev/s', { hint: 'Looks only' }),
  },
});

export type BookTuning = SectionValues<typeof bookSection>;
