import { bool, defineSection, num, type SectionValues } from '../../../config/params';

export const webSwingSection = defineSection({
  id: 'webSwing', label: 'Web swinging', scope: 'fighter', order: 50, collapsed: false,
  params: {
    anchorMaxDistance: num('Max anchor distance', 120, 10, 200, 1, 'm'),
    anchorMinDistance: num('Min anchor distance', 5, 0, 20, 0.5, 'm'),
    anchorMinHeightAbove: num('Min height above', 4, 0, 30, 0.5, 'm'),
    anchorMaxAngle: num('Max anchor angle', 75, 10, 180, 1, 'deg', { hint: 'From camera forward' }),
    priorityRange: num('Drone grab range', 25, 2, 100, 1, 'm', { hint: 'Along the ground' }),
    priorityAngle: num('Drone grab cone', 25, 2, 60, 1, 'deg', { hint: 'From the crosshair' }),
    idealDistance: num('Ideal distance', 28, 5, 80, 1, 'm'),
    weightDistance: num('Weight: distance', 1, 0, 5, 0.1),
    weightAngle: num('Weight: angle', 1.2, 0, 5, 0.1),
    weightVelocity: num('Weight: velocity', 0.6, 0, 5, 0.1),
    requireLineOfSight: bool('Require line of sight', true),
    tetherLengthFactor: num('Rope length factor', 0.88, 0.5, 1, 0.01, '×'),
    tetherMinLength: num('Min rope length', 8, 2, 40, 0.5, 'm'),
    tetherMaxLength: num('Max rope length', 28, 8, 100, 1, 'm', { hint: 'Caps the reeled rope' }),
    reelSpeed: num('Reel speed', 40, 0, 80, 0.5, 'm/s'),
    swingGravity: num('Swing gravity', 42, 10, 100, 1, 'm/s²', { hint: 'Independent of jump gravity' }),
    swingSteerAccel: num('Swing steering', 20, 0, 60, 1, 'm/s²'),
    swingDrag: num('Swing drag', 0.04, 0, 2, 0.01, '1/s'),
    attachBoost: num('Attach boost', 4, 0, 20, 0.5, 'm/s'),
    groundLiftVelocity: num('Ground lift', 11, 0, 30, 0.5, 'm/s', { hint: 'Hop when attaching on foot' }),
    groundClearance: num('Ground clearance', 1.5, 0, 10, 0.5, 'm', { hint: 'Rope is kept short enough to miss the floor' }),
    maxSwingSpeed: num('Max swing speed', 48, 10, 120, 1, 'm/s'),
    releaseVelocityMultiplier: num('Release speed', 1.08, 0.5, 1.5, 0.01, '×'),
    releaseUpBoost: num('Release up boost', 4, 0, 20, 0.5, 'm/s'),
    releaseAimBlend: num('Release aim blend', 0.35, 0, 1, 0.05, undefined, { hint: 'Turns toward the look direction' }),
    refundAirJumps: bool('Refund air jumps', true, { hint: 'On attach' }),
    droneSwingDrag: num('Drone hang drag', 1.2, 0, 6, 0.1, '1/s', { hint: 'Calms the swing under the drone' }),
    reattachCooldown: num('Reattach cooldown', 0.12, 0, 1, 0.01, 's'),
    groundDetachTime: num('Ground detach time', 0.08, 0, 0.5, 0.01, 's'),
  },
});

export type WebSwingTuning = SectionValues<typeof webSwingSection>;

export const webZipSection = defineSection({
  id: 'webZip', label: 'Web zip', scope: 'fighter', order: 51, collapsed: false,
  params: {
    zipSpeed: num('Zip speed', 42, 10, 80, 1, 'm/s'),
    zipSnap: num('Zip snap', 14, 1, 60, 1, '1/s', { hint: 'How fast it reaches full speed' }),
    zipArriveDistance: num('Arrive distance', 1.5, 0.5, 5, 0.1, 'm'),
    zipExitCarry: num('Exit carry', 0.5, 0, 1, 0.05),
    zipArrivePop: num('Arrive pop', 10, 0, 30, 0.5, 'm/s'),
    zipDroneAngle: num('Drone zip cone', 10, 1, 45, 1, 'deg', { hint: 'Look at the drone to zip' }),
    zipJumpUp: num('Zip jump up', 12, 0, 40, 0.5, 'm/s', { hint: 'Space mid-zip' }),
    zipMaxTime: num('Max zip time', 1.5, 0.3, 5, 0.1, 's'),
  },
});

export type WebZipTuning = SectionValues<typeof webZipSection>;
