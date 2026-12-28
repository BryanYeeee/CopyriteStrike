// How combat looks. Render only.
import { defineSection, int, num, type SectionValues } from '../config/params';

export const vfxSection = defineSection({
  id: 'vfx', label: 'Combat effects', scope: 'common', order: 26, collapsed: true,
  params: {
    hitFlashTime: num('Hit flash', 0.08, 0, 0.3, 0.01, 's'),
    tumbleRate: num('Tumble rate', 0.6, 0, 2, 0.05, 'rad per m'),
    landSquash: num('Landing squash', 0.012, 0, 0.05, 0.001, 'per m/s'),
    dummyTurnSharpness: num('Dummy turn', 6, 1, 30, 0.5, '1/s', { hint: 'Toward the player' }),
    sparkCount: int('Sparks per hit', 14, 0, 24),
    sparkSpeed: num('Spark speed', 10, 1, 30, 0.5, 'm/s'),
    sparkLife: num('Spark life', 0.25, 0.05, 1, 0.01, 's'),
    sparkSize: num('Spark length', 0.3, 0.05, 1, 0.01, 'm'),
    webStrandLength: num('Web strand length', 5, 0.5, 15, 0.5, 'm'),
    webStrandWidth: num('Web strand width', 1, 0.3, 3, 0.1, '×'),
    boltLife: num('Shock time', 0.35, 0.05, 1, 0.01, 's'),
    boltRefresh: num('Shock re-jitter', 0.04, 0.01, 0.2, 0.005, 's'),
    boltJitter: num('Shock jitter', 0.14, 0, 1.5, 0.05, 'm'),
    boltWidth: num('Shock width', 0.03, 0.01, 0.3, 0.005, 'm'),
    flashTime: num('Blast flash time', 0.15, 0.05, 1, 0.01, 's'),
    shockRingTime: num('Shock ring time', 0.3, 0.05, 1, 0.01, 's'),
    stunJitter: num('Stun jitter', 0.05, 0, 0.3, 0.005, 'm'),
    goreAmount: num('Gore amount', 1, 0, 2, 0.1, '×'),
    stainLife: num('Stain life', 7, 0.5, 30, 0.5, 's'),
    impactStar: num('Impact star', 1, 0, 3, 0.1, 'm'),
    splatSize: num('Splat size', 0.45, 0.1, 2, 0.05, 'm'),
    splatLife: num('Splat life', 4, 0.5, 20, 0.5, 's'),
  },
});

export type VfxTuning = SectionValues<typeof vfxSection>;
