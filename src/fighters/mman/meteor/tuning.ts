import { defineSection, num, type SectionValues } from '../../../config/params';

export const meteorSection = defineSection({
  id: 'meteor', label: 'Meteor Dive', scope: 'fighter', order: 60, collapsed: true,
  params: {
    groundHop: num('Hop off the ground', 14, 5, 30, 0.5, 'm/s'),
    windup: num('Windup', 0.12, 0, 0.6, 0.01, 's'),
    startSpeed: num('Dive start speed', 20, 5, 60, 1, 'm/s'),
    accel: num('Dive speed-up', 90, 0, 300, 5, 'm/s²'),
    maxSpeed: num('Dive top speed', 70, 20, 120, 1, 'm/s'),
    radius: num('Impact radius', 4, 1, 12, 0.5, 'm'),
    radiusPerM: num('Radius per metre dived', 0.15, 0, 1, 0.01, 'm'),
    radiusMax: num('Largest radius', 9, 2, 25, 0.5, 'm'),
    damage: num('Damage', 8, 0, 30, 0.5, '%'),
    damagePerM: num('Damage per metre', 0.1, 0, 1, 0.01, '%'),
    damageMax: num('Most damage', 14, 0, 40, 0.5, '%'),
    upBase: num('Upward base knockback', 16, 0, 60, 0.5, 'm/s'),
    upGrowth: num('Upward growth', 38, 0, 120, 0.5, 'm/s'),
    upAngle: num('Launch angle', 85, 0, 90, 1, '°'),
    kneel: num('Kneel', 0.22, 0, 1, 0.01, 's'),
    cancelAfter: num('Cancel after', 0.08, 0, 0.5, 0.01, 's'),
    diveLook: num('Dive look down', 48, 0, 85, 1, '°'),
    diveLookTime: num('Dive look takes', 0.2, 0.02, 1, 0.01, 's'),
    cooldown: num('Cooldown', 3, 0, 15, 0.5, 's'),
    dragSlamSpeed: num('Drag slam speed', 40, 10, 100, 1, 'm/s'),
    dragDownTime: num('Slammed for', 1.2, 0.2, 4, 0.1, 's'),
    dragDamage: num('Slam damage', 12, 0, 40, 0.5, '%'),
  },
});
export type MeteorTuning = SectionValues<typeof meteorSection>;
