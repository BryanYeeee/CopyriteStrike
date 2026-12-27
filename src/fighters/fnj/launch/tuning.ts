import { defineSection, num, type SectionValues } from '../../../config/params';

export const launchSection = defineSection({
  id: 'launch', label: 'Launch F (3 as J)', scope: 'fighter', order: 60, collapsed: true,
  params: {
    loadTime: num('Loading', 0.45, 0.1, 2, 0.01, 's'),
    growth: num('J grows', 6, 1, 12, 0.1, '×', { hint: 'How high he throws from. His capsule stays small' }),
    aimTime: num('Aims for', 5, 0.5, 30, 0.5, 's'),
    aimSpeed: num('Shuffle speed', 3, 0, 15, 0.5, 'm/s'),
    aimPull: num('Camera pull-back', 1.8, 1, 4, 0.05, '×', { hint: 'While loaded' }),
    aimLift: num('View lifts by', 2, 0, 8, 0.05, 'm', { hint: 'Times the pull-back' }),
    aimSide: num('View over his right by', 1.6, 0, 6, 0.05, 'm', { hint: 'Times the pull-back' }),
    swingTime: num('Swing', 0.28, 0.05, 1, 0.01, 's', { hint: 'From LMB to the shot' }),
    flySpeed: num('Flight speed', 46, 5, 90, 1, 'm/s'),
    flyTime: num('Flies straight for', 1.2, 0.1, 4, 0.05, 's', { hint: 'Aimed up, or level with nothing ahead. Downward he goes on to the floor' }),
    parasolAngle: num('Parasol only above', 15, 0, 89, 1, '°', { hint: 'Aimed lower than this he always comes down as an arrow' }),
    catchUp: num('J springs after him at', 1.8, 1.1, 4, 0.1, '×', { hint: 'Of the flight speed, until he is right behind' }),
    followGap: num('J follows by', 2.6, 0.5, 5, 0.1, 'm', { applies: 'next-action' }),
    coast: num('Keeps after that', 0.35, 0, 1, 0.01, '×', { hint: 'Of his speed, until he starts to fall' }),
    fallSpeed: num('Parasol sinks at', 4.5, 0.5, 30, 0.1, 'm/s'),
    driftSpeed: num('Parasol steers at', 8, 0, 40, 0.5, 'm/s'),
    pierceDamage: num('Pierce damage', 12, 0, 60, 0.5, '%'),
    pierceBase: num('Pierce knockback', 9, 0, 60, 0.5, 'm/s'),
    pierceGrowth: num('Pierce growth', 8, 0, 120, 1, 'm/s'),
    impactDamage: num('Impact damage', 16, 0, 60, 0.5, '%'),
    impactBase: num('Impact knockback', 13, 0, 60, 0.5, 'm/s'),
    impactGrowth: num('Impact growth', 20, 0, 120, 1, 'm/s'),
    impactRadius: num('Impact radius', 3.5, 0.5, 12, 0.1, 'm'),
    impactShake: num('Impact shake', 24, 0, 80, 1, '%', { hint: 'As a hit of this damage would' }),
    stickTime: num('Stuck for', 0.35, 0, 2, 0.01, 's'),
    cooldown: num('Cooldown', 8, 0, 60, 0.5, 's'),
  },
});
export type LaunchTuning = SectionValues<typeof launchSection>;
