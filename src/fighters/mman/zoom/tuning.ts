import { defineSection, num, type SectionValues } from '../../../config/params';

export const zoomSection = defineSection({
  id: 'zoom', label: 'Zoom', scope: 'fighter', order: 53, collapsed: true,
  params: {
    tapTime: num('Tap time', 0.18, 0.05, 0.4, 0.01, 's'),
    windup: num('Windup', 0.1, 0, 0.5, 0.01, 's'),
    windupDrag: num('Windup drag', 12, 0, 40, 1, '1/s'),
    zoomSpeed: num('Zoom speed', 34, 15, 80, 1, 'm/s'),
    turnResponse: num('Turn response', 8, 1, 30, 0.5, '1/s'),
    drift: num('Drift', 0.12, 0.02, 1, 0.01, 's'),
    flyPunchInterval: num('Fly-by interval', 0.16, 0.05, 0.6, 0.01, 's'),
    flyPunchReach: num('Fly-by reach', 2.5, 0.5, 5, 0.1, 'm'),
    flyPunchRadius: num('Fly-by radius', 2.4, 0.3, 5, 0.1, 'm'),
    flyPunchDamage: num('Fly-by damage', 3, 0, 30, 0.5, '%'),
    flyPunchBase: num('Fly-by base knockback', 26, 0, 60, 0.5, 'm/s'),
    flyPunchGrowth: num('Fly-by growth', 23, 0, 80, 0.5, 'm/s'),
    flyPunchLift: num('Fly-by least lift', 25, -90, 90, 1, '°'),
    flyPunchStun: num('Fly-by stun', 0.35, 0, 1.5, 0.05, 's'),
    pickupReach: num('Contact reach', 1.1, 0, 3, 0.05, 'm'),
  },
});
export type ZoomTuning = SectionValues<typeof zoomSection>;

export const burstSection = defineSection({
  id: 'burst', label: 'Burst', scope: 'fighter', order: 54, collapsed: true,
  params: {
    burstSpeed: num('Burst speed', 48, 15, 100, 1, 'm/s'),
    burstTime: num('Burst time', 0.16, 0.05, 0.6, 0.01, 's'),
    burstDecay: num('Burst decay', 0.25, 0.05, 1, 0.01, 's'),
    burstCooldown: num('Burst cooldown', 0.35, 0, 3, 0.05, 's'),
  },
});
export type BurstTuning = SectionValues<typeof burstSection>;
