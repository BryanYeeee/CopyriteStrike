import { defineSection, num, type SectionValues } from '../../config/params';

export const formationSection = defineSection({
  id: 'formation', label: 'Formation', scope: 'fighter', order: 49, collapsed: true,
  params: {
    spacing: num('Spacing', 1.2, 0.8, 2.5, 0.05, 'm'),
    laneAngle: num('Lane angle', 45, 0, 90, 1, '°'),
    fanTime: num('Angle opens or closes in', 0.18, 0, 0.6, 0.01, 's'),
    catchUp: num('Partner catch-up speed', 20, 5, 40, 0.5, 'm/s'),
    leash: num('Snap back beyond', 8, 3, 20, 0.5, 'm'),
    jLift: num('View height as J', -0.75, -1.2, 0.5, 0.05, 'm'),
  },
});
export type FormationTuning = SectionValues<typeof formationSection>;

export const swapSection = defineSection({
  id: 'swap', label: 'Swap (1)', scope: 'fighter', order: 50, collapsed: true,
  params: {
    turnTime: num('Camera turn', 0.22, 0, 0.8, 0.01, 's'),
  },
});
export type SwapTuning = SectionValues<typeof swapSection>;

export const vaultSection = defineSection({
  id: 'vault', label: 'Hand launch (double jump)', scope: 'fighter', order: 52, collapsed: true,
  params: {
    loadTime: num('Load', 0.09, 0, 0.3, 0.01, 's'),
    sink: num('Sink', 1.5, 0, 6, 0.1, 'm/s'),
    heaveTime: num('Heave', 0.11, 0.02, 0.4, 0.01, 's'),
    launchSpeed: num('Launch speed', 17, 5, 40, 0.5, 'm/s'),
    boost: num('Push the way you steer', 3, 0, 15, 0.5, 'm/s'),
  },
});
export type VaultTuning = SectionValues<typeof vaultSection>;

export const arsenalSection = defineSection({
  id: 'arsenal', label: 'Sword swap (2)', scope: 'fighter', order: 53, collapsed: true,
  params: {
    swapTime: num('Before the next stroke', 0.16, 0, 0.6, 0.01, 's'),
  },
});
export type ArsenalTuning = SectionValues<typeof arsenalSection>;

export const comboSection = defineSection({
  id: 'combo', label: 'Combo (LMB)', scope: 'fighter', order: 51, collapsed: true,
  params: {
    markTime: num('Mark lasts', 4, 1, 10, 0.25, 's'),
    turnRate: num('Turn while attacking', 900, 90, 1800, 10, '°/s'),
    windup: num('Windup', 0.15, 0.08, 0.4, 0.01, 's', { applies: 'next-action' }),
    delay: num('Partner windup', 0.32, 0.05, 0.7, 0.01, 's', { applies: 'next-action' }),
    recovery: num('Recovery', 0.22, 0.12, 0.6, 0.01, 's', { applies: 'next-action' }),
    swordReach: num('Sword reach', 2.25, 1, 4, 0.05, 'm'),
    fistReach: num('Punch reach', 3.65, 1, 7, 0.05, 'm'),
    swordDamage: num('Slash damage', 5, 0, 25, 0.5, '%'),
    fistDamage: num('Punch damage', 6, 0, 25, 0.5, '%'),
    setupSpeed: num('Opening hit knockback', 1, 0, 10, 0.25, 'm/s'),
    base: num('Base knockback', 5, 0, 25, 0.5, 'm/s'),
    growth: num('Knockback growth', 13, 0, 50, 0.5, 'm/s'),
    angle: num('Launch angle', 22, 0, 90, 1, '°'),
  },
});
export type ComboTuning = SectionValues<typeof comboSection>;
