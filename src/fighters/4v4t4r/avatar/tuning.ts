import { num, type SectionValues } from '../../../config/params';

export const avatarSection = {
  id: 'avatar', label: 'Avatar State', scope: 'fighter', order: 40, collapsed: false,
  params: {
    avatarDuration: num('Avatar State lasts', 20, 3, 60, 1, 's'),
    avatarCooldown: num('Avatar cooldown', 60, 0, 300, 5, 's'),
    riseTime: num('Rise time', 0.7, 0, 3, 0.05, 's'),
    riseHeight: num('Rise height', 4, 0, 12, 0.1, 'm'),
    flySpeed: num('Flight speed', 18, 3, 40, 0.5, 'm/s'),
    flyAccel: num('Flight acceleration', 32, 2, 150, 1, 'm/s²'),
    climb: num('Climb speed', 10, 1, 40, 0.5, 'm/s'),
    descend: num('Descent speed', 10, 1, 40, 0.5, 'm/s'),
    ballRadius: num('Air ball radius', 4.5, 0.5, 10, 0.1, 'm'),
    flyDrift: num('Flight drift braking', 13, 0, 80, 1, 'm/s²'),
    ringBlock: num('Ring chunk size', 0.85, 0.1, 3, 0.05, 'm'),
    avatarCamera: num('Avatar camera', 2.8, 1, 5, 0.1, '×'),
    avatarGrow: num('Avatar size', 1.8, 1, 3, 0.05, '×'),
    avatarShoulder: num('Avatar shoulder offset', 1.5, 0, 4, 0.05, 'm'),
    avatarLift: num('Avatar camera lift', 0.5, 0, 3, 0.05, 'm'),
    segments: num('Ring segments', 12, 1, 24, 1, ''),
    volleyRate: num('Stream rate', 15, 1, 30, 1, '/s'),
    shotsPerSegment: num('Shots per segment', 5, 1, 12, 1, ''),
    rebuildRate: num('Rebuild rate', 6, 1, 30, 0.5, '/s'),
    avatarRockDamage: num('Rock shot damage', 1.5, 0, 30, 0.1, '%'),
    avatarWaterDamage: num('Water shot damage', 0.8, 0, 30, 0.1, '%'),
    avatarFireDamage: num('Fire shot damage', 1.2, 0, 30, 0.1, '%'),
    endPush: num('End burst push', 10, 0, 40, 0.5, 'm/s'),
    endRadius: num('End burst radius', 12, 1, 40, 0.5, 'm'),
  },
} as const;
export type AvatarTuning = SectionValues<typeof avatarSection>;
