import { defineSection, num, type SectionValues } from '../../../config/params';

export const bookSection = defineSection({
  id: 'book', label: 'Book (LMB)', scope: 'fighter', order: 50, collapsed: false,
  params: {
    bookSpeed: num('Throw speed', 38, 3, 90, 0.5, 'm/s'),
    bookLaunchYaw: num('Launch yaw', 90, 0, 135, 1, 'deg', { hint: 'How far to his right it leaves; 90 is a circle through the aim' }),
    bookReach: num('Reach', 16, 4, 40, 0.5, 'm', { hint: 'Far point of the loop, along the aim' }),
    bookMaxScale: num('Max size', 10, 1, 20, 0.1, '×'),
    bookGrowTime: num('Grow time', 0.35, 0.05, 2, 0.05, 's'),
    bookLength: num('Length', 2.5, 1, 5, 0.1, '×', { hint: 'Stretch along the long axis' }),
    bookRadius: num('Hit thickness', 0.35, 0.05, 1, 0.05, 'm', { hint: 'Half the disc height, at size 1' }),
    bookRestartTime: num('Restart time', 0.15, 0.02, 1, 0.01, 's', { hint: 'Coming home from rest after a wall' }),
    bookReturnSpeed: num('Return speed', 42, 3, 120, 0.5, 'm/s'),
    bookReturnTurn: num('Return turn rate', 540, 30, 1080, 10, 'deg/s'),
    bookReturnTime: num('Speed-up after', 1, 0.5, 10, 0.1, 's', { hint: 'Then doubles each second' }),
    bookShrinkDistance: num('Shrink distance', 10, 1, 20, 0.5, 'm'),
    bookCatchRadius: num('Catch radius', 0.9, 0.2, 3, 0.05, 'm'),
    bookDamage: num('Damage out', 7, 0, 30, 0.5, '%'),
    bookReturnDamage: num('Damage back', 4, 0, 30, 0.5, '%'),
    bookBaseKnockback: num('Knockback', 9, 0, 30, 0.5, 'm/s'),
    bookKnockbackGrowth: num('Knockback growth', 0.9, 0, 60, 0.1, 'm/s'),
    bookLaunchAngle: num('Launch angle', 35, 0, 90, 1, 'deg'),
    bookSpin: num('Spin', 3, 0, 10, 0.1, 'rev/s', { hint: 'Looks only' }),
    bookHoldTime: num('Hold to stay out', 0.2, 0.05, 1, 0.05, 's', { hint: 'Holding LMB this long keeps it out' }),
    bookHoverSpin: num('Hover spin', 3, 0, 40, 0.5, 'rev/s', { hint: 'Also how often it hits: twice a turn' }),
    bookHoverSpinMax: num('Hover spin cap', 14, 3, 40, 0.5, 'rev/s', { hint: 'Wine can not spin it faster than this' }),
    bookWineSpin: num('Wine spin boost', 1.5, 0, 10, 0.1, 'rev/s', { hint: 'Per wine flask that hits it' }),
    bookBlessGrow: num('Blessing growth', 0.5, 0, 3, 0.05, '×', { hint: 'Size added per holy flask: 1 + this × flasks' }),
    bookBlessMax: num('Blessing cap', 6, 1, 20, 0.5, '×', { hint: 'Biggest size multiplier' }),
    bookPlatformShare: num('Platform size', 0.7, 0.3, 1, 0.05, '×', { hint: 'Side as a share of the disc diameter' }),
    bookPlatformThickness: num('Platform thickness', 0.2, 0.05, 1, 0.05, 'm'),
    bookHoverDamage: num('Hover damage', 3, 0, 30, 0.5, '%'),
  },
});

export type BookTuning = SectionValues<typeof bookSection>;
