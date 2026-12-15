import { bool, defineSection, num, type SectionValues } from '../../../config/params';

export const spiderDroneSection = defineSection({
  id: 'spiderDrone', label: 'Spider drone (3)', scope: 'fighter', order: 56, collapsed: false,
  params: {
    cooldown: num('Cooldown', 1, 0, 10, 0.1, 's'),
    droneHeight: num('Height above you', 8, 2, 30, 0.5, 'm'),
    droneTravelSpeed: num('Travel speed', 14, 1, 60, 1, 'm/s'),
    droneWanderRadius: num('Wander radius', 6, 0, 20, 0.5, 'm'),
    droneWanderSpeed: num('Wander speed', 2.5, 0, 10, 0.1, 'm/s'),
    droneBob: num('Bob height', 0.6, 0, 3, 0.1, 'm'),
    droneHoldStill: bool('Hold still when webbed', true),
  },
});

export type SpiderDroneTuning = SectionValues<typeof spiderDroneSection>;
