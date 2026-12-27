import { defineSection, num, type SectionValues } from '../../../config/params';

export const blueSection = defineSection({
  id: 'blue', label: 'Blue Form (4 as J)', scope: 'fighter', order: 61, collapsed: true,
  params: {
    blueTime: num('Lasts', 14, 1, 120, 1, 's'),
    cooldown: num('Cooldown', 14, 0, 120, 1, 's', { hint: 'From being back beside F' }),
    flySpeed: num('Speed', 17, 2, 60, 0.5, 'm/s'),
    fastSpeed: num('Speed with Shift', 25, 2, 80, 0.5, 'm/s'),
    response: num('Response', 8, 0.5, 40, 0.5, '1/s'),
    flyHeight: num('Body height', 1.3, 0.8, 3, 0.05, 'm', { applies: 'next-action', hint: 'The capsule: his length is only drawn' }),
    armCount: num('Arms', 5, 1, 5, 1),
    armRange: num('Arms reach', 16, 2, 60, 0.5, 'm'),
    pullSpeed: num('Arms pull at', 30, 5, 120, 1, 'm/s'),
    armHold: num('Arms hold for', 3, 0.2, 30, 0.1, 's', { hint: 'From the first catch' }),
    armCooldown: num('Arms cooldown', 3, 0, 60, 0.5, 's'),
    flurryTick: num('Flurry: a hit every', 0.12, 0.03, 1, 0.01, 's'),
    flurryRadius: num('Flurry radius', 3.4, 1, 12, 0.1, 'm'),
    flurryDamage: num('Flurry damage', 1.8, 0, 20, 0.1, '%'),
    finishBase: num('Eighth hit knockback', 11, 0, 60, 0.5, 'm/s'),
    finishGrowth: num('Eighth hit growth', 22, 0, 120, 1, 'm/s'),
    finishAngle: num('Eighth hit angle', 40, 0, 90, 1, '°'),
    cameraScale: num('Camera pull-back', 1.5, 1, 3, 0.05, '×'),
    returnSpeed: num('Streaks home at', 42, 5, 120, 1, 'm/s'),
  },
});
export type BlueTuning = SectionValues<typeof blueSection>;
