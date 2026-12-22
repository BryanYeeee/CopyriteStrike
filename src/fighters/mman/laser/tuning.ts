import { defineSection, num, type SectionValues } from '../../../config/params';

export const laserSection = defineSection({
  id: 'laser', label: 'Laser eyes', scope: 'fighter', order: 58, collapsed: true,
  params: {
    laserRange: num('Range', 60, 10, 150, 1, 'm'),
    laserTick: num('Hit every', 0.1, 0.03, 0.5, 0.01, 's'),
    tickDamage: num('Damage a hit', 0.8, 0, 10, 0.1, '%'),
    laserPush: num('Push', 3, 0, 30, 0.5, 'm/s'),
    laserStun: num('Stun', 0.25, 0, 1, 0.05, 's'),
    stopTime: num('Stop time in air', 0.15, 0.01, 1, 0.01, 's'),
    laserFuel: num('Fuel', 4, 0.5, 20, 0.5, 's'),
    laserRegen: num('Refill', 1, 0, 5, 0.1, 's/s'),
    regenDelay: num('Refill delay', 0.6, 0, 3, 0.1, 's'),
    restartFuel: num('Fuel to restart', 1, 0, 5, 0.1, 's'),
  },
});
export type LaserTuning = SectionValues<typeof laserSection>;
