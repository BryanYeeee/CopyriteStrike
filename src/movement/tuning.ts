// Movement sections. Base defaults; fighters override them in their definition.
import { bool, defineSection, int, num, type SectionValues } from '../config/params';
import type { InputTuning } from '../config/sections/input';

export const groundSection = defineSection({
  id: 'ground', label: 'General movement', scope: 'fighter', order: 10, collapsed: false,
  params: {
    runSpeed: num('Run speed', 8, 2, 30, 0.1, 'm/s'),
    sprintSpeed: num('Sprint speed', 13, 4, 40, 0.1, 'm/s'),
    crouchSpeed: num('Crouch speed', 3.5, 1, 8, 0.1, 'm/s'),
    groundAccel: num('Run acceleration', 60, 5, 200, 1, 'm/s²', { hint: '0 → run speed' }),
    sprintAccel: num('Sprint acceleration', 22, 5, 150, 1, 'm/s²', { hint: 'run → sprint speed' }),
    groundDecel: num('Braking', 45, 5, 200, 1, 'm/s²', { hint: 'No input, or reversing' }),
    groundFriction: num('Overspeed friction', 2, 0, 10, 0.1, '1/s'),
    groundTurnGrip: num('Turn grip', 75, 10, 300, 1, 'm/s²', { hint: 'Turn rate = grip / speed' }),
    reverseAngle: num('Reverse angle', 150, 90, 180, 1, 'deg', { hint: 'Beyond this, input brakes' }),
    rotationSpeed: num('Facing turn rate', 720, 90, 2000, 10, 'deg/s'),
  },
});

export const airSection = defineSection({
  id: 'air', label: 'Jumping', scope: 'fighter', order: 20, collapsed: false,
  params: {
    gravity: num('Gravity', 32, 5, 100, 1, 'm/s²'),
    groundJumpRiseGravity: num('Ground jump rise gravity', 1, 1, 4, 0.05, '×'),    fallGravityMultiplier: num('Fall gravity', 1.5, 1, 4, 0.1, '×'),
    jumpCutGravityMultiplier: num('Jump cut gravity', 2.2, 1, 5, 0.1, '×'),
    maxFallSpeed: num('Max fall speed', 55, 10, 120, 1, 'm/s'),
    jumpVelocity: num('Jump velocity', 13, 3, 40, 0.1, 'm/s'),
    maxAirJumps: int('Air jumps', 1, 0, 3),
    airJumpVelocity: num('Air jump velocity', 11, 3, 40, 0.1, 'm/s'),
    airJumpRedirect: num('Air jump redirect', 0.7, 0, 1, 0.05),
    airJumpBoost: num('Air jump boost', 2, 0, 15, 0.1, 'm/s'),
    airAccel: num('Air acceleration', 28, 0, 120, 1, 'm/s²'),
    airControl: num('Air control', 0.55, 0, 1, 0.05, undefined, { hint: 'Fraction of ground turn grip' }),
    airFriction: num('Air friction', 0.25, 0, 5, 0.05, '1/s'),
    coyoteTime: num('Coyote time', 0.1, 0, 0.3, 0.01, 's'),
    jumpBufferTime: num('Jump buffer', 0.12, 0, 0.4, 0.01, 's'),
    flipDuration: num('Flip duration', 0.42, 0.15, 1, 0.01, 's'),
  },
});

export const slideSection = defineSection({
  id: 'slide', label: 'Sliding', scope: 'fighter', order: 30, collapsed: false,
  params: {
    slideMinEntrySpeed: num('Min entry speed', 5, 0, 15, 0.1, 'm/s', { hint: 'Slower, Ctrl crouches' }),
    slideEntryBoost: num('Entry boost', 4, 0, 30, 0.1, 'm/s'),
    slideBoostMaxSpeed: num('Boost speed cap', 20, 5, 50, 0.5, 'm/s'),
    slideBoostCooldown: num('Boost cooldown', 0.8, 0, 3, 0.05, 's'),
    slideFriction: num('Slide friction', 10, 0, 40, 0.5, 'm/s²'),
    slideSteering: num('Slide steering', 25, 0, 100, 1, 'm/s²'),
    slideMinDuration: num('Min duration', 0.35, 0, 1, 0.01, 's'),
    slideMaxDuration: num('Max duration', 1.4, 0, 5, 0.1, 's', { hint: '0 = unlimited' }),
    slideExitSpeed: num('Exit speed', 4, 0, 12, 0.1, 'm/s'),
    slideSlopeGravityScale: num('Slope gravity', 1, 0, 3, 0.05, '×'),
    slideJumpVelocity: num('Slide jump velocity', 12, 3, 40, 0.1, 'm/s'),
    slideJumpBoost: num('Slide jump boost', 2, 0, 15, 0.1, 'm/s'),
    slideOnLand: bool('Slide on landing', true, { hint: 'Landing with Ctrl held slides' }),
    slideTransitionTime: num('Height blend', 0.12, 0, 0.5, 0.01, 's', { hint: 'Visual and camera only' }),
  },
});

export const rollSection = defineSection({
  id: 'roll', label: 'Rolling', scope: 'fighter', order: 40, collapsed: false,
  params: {
    rollSpeed: num('Roll speed', 12, 3, 80, 0.5, 'm/s', { hint: 'Peak' }),
    rollDuration: num('Roll duration', 0.4, 0.1, 1.5, 0.01, 's', { applies: 'next-action' }),
    rollRampTime: num('Ramp time', 0.05, 0, 0.3, 0.01, 's'),
    rollFriction: num('Speed decay', 3, 0, 20, 0.1, '1/s'),
    rollSteering: num('Roll steering', 15, 0, 100, 1, 'm/s²'),
    rollRecoveryTime: num('Recovery', 0.15, 0, 1, 0.01, 's'),
    rollJumpCancel: num('Jump cancel after', 0.5, 0, 1, 0.05, undefined, { hint: '1 = never' }),
    airRollSpeed: num('Air roll speed', 16, 3, 80, 0.5, 'm/s'),
    airRollDownSpeed: num('Air roll dive', 7, 0, 30, 0.5, 'm/s', { hint: 'Downward push' }),
    airRollDuration: num('Air roll duration', 0.2, 0.05, 0.6, 0.01, 's', { applies: 'next-action' }),
    maxAirRolls: int('Air rolls', 1, 0, 3),
  },
});

export const collisionSection = defineSection({
  id: 'collision', label: 'Collision', scope: 'fighter', order: 90, collapsed: true,
  params: {
    maxWalkableSlope: num('Max walkable slope', 50, 20, 75, 1, 'deg'),
    stepHeight: num('Step height', 0.35, 0, 0.7, 0.01, 'm'),
    snapDistance: num('Snap distance', 0.3, 0, 0.8, 0.01, 'm'),
    groundProbeDistance: num('Ground probe', 0.12, 0.02, 0.5, 0.01, 'm'),
    groundedMaxUpSpeed: num('Grounded max rise', 1, 0, 5, 0.1, 'm/s'),
    rampLaunchMinSpeed: num('Ramp launch speed', 1, 0, 5, 0.1, 'm/s'),
  },
});

export const MOVEMENT_SECTIONS = [
  groundSection, airSection, slideSection, rollSection, collisionSection,
];

export type GroundTuning = SectionValues<typeof groundSection>;
export type AirTuning = SectionValues<typeof airSection>;
export type SlideTuning = SectionValues<typeof slideSection>;
export type RollTuning = SectionValues<typeof rollSection>;
export type CollisionTuning = SectionValues<typeof collisionSection>;

/** The live objects a motor reads. */
export interface MovementTuningSet {
  readonly ground: GroundTuning;
  readonly air: AirTuning;
  readonly slide: SlideTuning;
  readonly roll: RollTuning;
  readonly collision: CollisionTuning;
  readonly input: InputTuning;
  /** A profile with no air jumps: none is spent, the count is kept and presses stay buffered. */
  readonly holdAirJumps?: boolean;
}
