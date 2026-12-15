import { bool, defineSection, num, type SectionValues } from '../../../config/params';

export const webSwingSection = defineSection({
  id: 'webSwing', label: 'Web swinging', scope: 'fighter', order: 50, collapsed: false,
  params: {
    anchorMaxDistance: num('Max anchor distance', 55, 10, 120, 1, 'm'),
    anchorMinDistance: num('Min anchor distance', 5, 0, 20, 0.5, 'm'),
    anchorMinHeightAbove: num('Min height above', 4, 0, 30, 0.5, 'm'),
    anchorMaxAngle: num('Max anchor angle', 75, 10, 180, 1, 'deg', { hint: 'From camera forward' }),
    idealDistance: num('Ideal distance', 28, 5, 80, 1, 'm'),
    weightDistance: num('Weight: distance', 1, 0, 5, 0.1),
    weightAngle: num('Weight: angle', 1.2, 0, 5, 0.1),
    weightVelocity: num('Weight: velocity', 0.6, 0, 5, 0.1),
    requireLineOfSight: bool('Require line of sight', true),
    tetherLengthFactor: num('Rope length factor', 0.88, 0.5, 1, 0.01, '×'),
    tetherMinLength: num('Min rope length', 8, 2, 40, 0.5, 'm'),
    reelSpeed: num('Reel speed', 18, 0, 40, 0.5, 'm/s'),
    swingGravityScale: num('Swing gravity', 1, 0.2, 3, 0.05, '×'),
    swingSteerAccel: num('Swing steering', 12, 0, 60, 1, 'm/s²'),
    swingDrag: num('Swing drag', 0.04, 0, 2, 0.01, '1/s'),
    attachBoost: num('Attach boost', 4, 0, 20, 0.5, 'm/s'),
    groundLiftVelocity: num('Ground lift', 11, 0, 30, 0.5, 'm/s', { hint: 'Hop when attaching on foot' }),
    groundClearance: num('Ground clearance', 1.5, 0, 10, 0.5, 'm', { hint: 'Rope is kept short enough to miss the floor' }),
    maxSwingSpeed: num('Max swing speed', 48, 10, 120, 1, 'm/s'),
    releaseVelocityMultiplier: num('Release speed', 1.08, 0.5, 1.5, 0.01, '×'),
    releaseUpBoost: num('Release up boost', 4, 0, 20, 0.5, 'm/s'),
    refundAirJumps: bool('Refund air jumps', true, { hint: 'On attach' }),
    reattachCooldown: num('Reattach cooldown', 0.12, 0, 1, 0.01, 's'),
    groundDetachTime: num('Ground detach time', 0.08, 0, 0.5, 0.01, 's'),
  },
});

export type WebSwingTuning = SectionValues<typeof webSwingSection>;
