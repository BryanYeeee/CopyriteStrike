import { defineSection, num, type SectionValues } from '../../../config/params';

export const spiderDroneSection = defineSection({
  id: 'spiderDrone', label: 'Spider drone (3)', scope: 'fighter', order: 56, collapsed: false,
  params: {
    cooldown: num('Cooldown', 1, 0, 10, 0.1, 's'),
    droneSize: num('Size', 3.5, 0.5, 8, 0.1, '×'),
    droneHeight: num('Height above you', 22, 2, 60, 0.5, 'm'),
    droneTravelSpeed: num('Travel speed', 30, 1, 80, 1, 'm/s'),
    droneDriveSpeed: num('Flying speed', 18, 1, 60, 1, 'm/s', { hint: 'WASD while webbed to it' }),
    droneClimbSpeed: num('Climb speed', 12, 1, 40, 1, 'm/s', { hint: 'Space and Ctrl' }),
    droneDriveAccel: num('Flying accel', 50, 5, 200, 5, 'm/s²'),
    droneMinHeight: num('Lowest height', 3, 0, 15, 0.5, 'm'),
    droneWanderRadius: num('Wander radius', 6, 0, 20, 0.5, 'm'),
    droneWanderSpeed: num('Wander speed', 2.5, 0, 10, 0.1, 'm/s'),
    droneBob: num('Bob height', 0.6, 0, 3, 0.1, 'm'),
  },
});

export type SpiderDroneTuning = SectionValues<typeof spiderDroneSection>;
