import { bool, defineSection, num, type SectionValues } from '../../../config/params';

export const surfSection = defineSection({
  id: 'surf', label: 'Surf Mode (1)', scope: 'fighter', order: 56, collapsed: false,
  params: {
    surfDuration: num('Duration', 45, 5, 180, 1, 's'),
    surfCooldown: num('Cooldown', 12, 0, 60, 0.5, 's'),
    surfMountTime: num('Mount time', 0.6, 0.2, 1.5, 0.05, 's'),
    surfMountHop: num('Mount hop', 4, 0, 15, 0.5, 'm/s'),
    surfRunSpeed: num('Run speed', 24, 1, 60, 0.5, 'm/s'),
    surfSprintSpeed: num('Sprint speed', 55, 1, 120, 0.5, 'm/s'),
    surfAccel: num('Acceleration', 70, 1, 200, 1, 'm/s²'),
    surfTurnGrip: num('Turn grip', 90, 5, 300, 1, 'm/s²'),
    surfGroundFriction: num('Ground friction', 0.6, 0, 6, 0.05, '1/s'),
    surfAirAccel: num('Air acceleration', 60, 1, 200, 1, 'm/s²'),
    surfAirControl: num('Air control', 0.9, 0, 1, 0.05),
    surfAirFriction: num('Air friction', 0.1, 0, 3, 0.05, '1/s'),
    surfGravity: num('Gravity', 16, 2, 60, 0.5, 'm/s²'),
    surfKickflipVelocity: num('Kickflip velocity', 12, 2, 30, 0.5, 'm/s'),
    surfOllieVelocity: num('Ollie velocity', 11, 2, 30, 0.5, 'm/s'),
    surfEndlessJumps: bool('Endless jumps', true, { hint: 'Jump as often as you like while riding' }),
    surfAirJumps: num('Air jumps', 3, 0, 5, 1, undefined, { hint: 'Used when endless jumps is off' }),
    surfSlideFriction: num('Carve friction', 1.5, 0, 10, 0.1, 'm/s²'),
    surfExitGrace: num('Exit grace', 1.5, 0, 5, 0.1, 's', { hint: 'In the air when time runs out' }),
    boardHover: num('Board hover', 0.3, 0, 1, 0.01, 'm', { hint: 'Looks only' }),
    boardBounce: num('Board bob', 0.04, 0, 0.3, 0.01, 'm', { hint: 'Looks only' }),
    boardBounceRate: num('Bob rate', 1.2, 0, 4, 0.1, 'Hz', { hint: 'Looks only' }),
    boardWeave: num('Board weave', 12, 0, 30, 1, 'deg', { hint: 'Looks only' }),
    boardScale: num('Board size', 1.5, 1, 2.5, 0.05, '×', { hint: 'Looks only; the cross on his back stays as it is' }),
    backflipTime: num('Backflip time', 0.6, 0.2, 1.5, 0.05, 's', { hint: 'Sprint jump on the board; looks only' }),
    backflipHeight: num('Backflip height', 0.5, 0, 2, 0.05, 'm', { hint: 'Above the deck at mid-flip' }),
    crossReturnTime: num('Cross return', 0.5, 0.1, 2, 0.05, 's', { hint: 'Looks only' }),
  },
});

export type SurfTuning = SectionValues<typeof surfSection>;
