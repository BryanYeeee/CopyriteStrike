import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const crySection = defineSection({
  id: 'cry', label: 'Cry (1)', scope: 'fighter', order: 55, collapsed: true,
  params: {
    cryCastTime: num('Cast time', 0.8, 0.2, 2, 0.05, 's'),
    cryFountainRadius: num('Fountain radius', 5, 1, 12, 0.5, 'm'),
    cryPatches: int('Patches', 10, 1, 24),
    cryPatchRadius: num('Patch radius', 1.4, 0.4, 4, 0.1, 'm'),
    cryPatchLifetime: num('Patch lifetime', 6, 1, 20, 0.5, 's'),
    cryActivationRadius: num('Activation slack', 0.3, 0, 2, 0.05, 'm', { hint: 'How far outside a patch still counts' }),
    cryBoostMultiplier: num('Boost', 1.25, 1, 2, 0.01, '×', { hint: 'Walk and hop speed caps' }),
    cryBoostDuration: num('Boost afterglow', 1.5, 0, 6, 0.1, 's', { hint: 'How long it lasts after leaving water' }),
    cryCooldown: num('Cooldown', 8, 0, 30, 0.5, 's'),
    cryParticles: int('Tear drops', 60, 10, 200, undefined, { hint: 'Looks only' }),
  },
});

export type CryTuning = SectionValues<typeof crySection>;
