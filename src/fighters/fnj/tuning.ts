import { defineSection, int, num, type SectionValues } from '../../config/params';

export const formationSection = defineSection({
  id: 'formation', label: 'Formation', scope: 'fighter', order: 49, collapsed: true,
  params: {
    spacing: num('Spacing', 2.6, 0.8, 5, 0.05, 'm'),
    laneAngle: num('Lane angle', 45, 0, 90, 1, '°'),
    fanTime: num('Angle opens or closes in', 0.18, 0, 0.6, 0.01, 's'),
    catchUp: num('Partner catch-up speed', 30, 5, 60, 0.5, 'm/s'),
    leash: num('Snap back beyond', 8, 3, 20, 0.5, 'm'),
    cameraScale: num('Camera pull-back', 1.35, 1, 2, 0.05, '×'),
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
    partnerDelay: num('Partner answers after', 0.5, 0.2, 0.8, 0.01, 'beats'),
    comboGap: num('Pause that resets it', 0.8, 0.1, 3, 0.05, 's'),
    markTime: num('Mark lasts', 3, 0.5, 10, 0.25, 's'),
    turnRate: num('Turn while attacking', 900, 90, 1800, 10, '°/s'),
    bigEveryGrass: int('Big attack every (grass)', 5, 2, 12, 'beats'),
    bigEveryNight: int('Big attack every (night)', 5, 2, 12, 'beats'),
    bigEveryDemon: int('Big attack every (demon)', 3, 2, 12, 'beats'),
    lunge: num('Lunge', 0.8, 0, 3, 0.05, 'm'),
    airGravity: num('Fall gravity while striking', 0.45, 0, 1, 0.05, '×'),
    leadArc: num('Leader arc, each side', 60, 10, 180, 5, '°'),
    laneArc: num('Partner arc, each side', 45, 10, 180, 5, '°'),
    swordReach: num('Grass and demon reach (for now)', 3.6, 1, 8, 0.05, 'm'),
    punchReach: num('Punch reach', 6.3, 1, 12, 0.05, 'm'),
    punchDamage: num('Punch damage', 2.5, 0, 25, 0.25, '%'),
  },
});
export type ComboTuning = SectionValues<typeof comboSection>;

export const nightSection = defineSection({
  id: 'night', label: 'Night sword', scope: 'fighter', order: 55, collapsed: true,
  params: {
    reach: num('Reach', 4.2, 1, 10, 0.05, 'm'),
    curseMax: int('Most curse stacks', 8, 1, 20),
    curseTime: num('Curse lasts', 5, 0.5, 20, 0.25, 's'),
    curseInterval: num('Curse ticks every', 0.5, 0.1, 2, 0.05, 's'),
    hasteCast: num('Haste cast', 0.35, 0, 1.5, 0.01, 's'),
    hasteTime: num('Haste lasts', 4, 0.5, 20, 0.25, 's'),
    hasteRate: num('Haste attack speed', 1.6, 1, 3, 0.05, '×'),
  },
});
export type NightTuning = SectionValues<typeof nightSection>;
