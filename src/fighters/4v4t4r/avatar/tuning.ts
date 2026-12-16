import { num, type SectionValues } from '../../../config/params';

export const avatarSection = {
  id: 'avatar', label: 'Avatar State', scope: 'fighter', order: 40, collapsed: false,
  params: {
    avatarDuration: num('Avatar State lasts', 20, 3, 60, 1, 's'),
    avatarCooldown: num('Avatar cooldown', 60, 0, 300, 5, 's'),
    riseTime: num('Rise time', 0.7, 0, 3, 0.05, 's'),
    riseHeight: num('Rise height', 1.5, 0, 6, 0.1, 'm'),
    flySpeed: num('Flight speed', 14, 3, 40, 0.5, 'm/s'),
    flyAccel: num('Flight acceleration', 40, 5, 150, 1, 'm/s²'),
    climb: num('Climb speed', 10, 1, 40, 0.5, 'm/s'),
    descend: num('Descent speed', 10, 1, 40, 0.5, 'm/s'),
    ballRadius: num('Air ball radius', 1.7, 0.5, 5, 0.1, 'm'),
    segments: num('Ring segments', 12, 1, 24, 1, ''),
    volleyRate: num('Volleys', 3, 0.5, 12, 0.25, '/s'),
    rebuildRate: num('Rebuild rate', 6, 1, 30, 0.5, '/s'),
    avatarRockDamage: num('Rock damage', 6, 0, 30, 0.5, '%'),
    avatarWaterDamage: num('Water beam damage', 3, 0, 30, 0.5, '%'),
    avatarFireDamage: num('Fire bolt damage', 5, 0, 30, 0.5, '%'),
    endPush: num('End burst push', 10, 0, 40, 0.5, 'm/s'),
    endRadius: num('End burst radius', 5, 1, 20, 0.5, 'm'),
  },
} as const;
export type AvatarTuning = SectionValues<typeof avatarSection>;
