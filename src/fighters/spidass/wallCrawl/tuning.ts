import { bool, defineSection, num, type SectionValues } from '../../../config/params';

export const wallCrawlSection = defineSection({
  id: 'wallCrawl', label: 'Wall crawl', scope: 'fighter', order: 52, collapsed: false,
  params: {
    wallEnterAngle: num('Enter angle', 50, 0, 90, 1, 'deg', { hint: 'How squarely to push in' }),
    crawlSpeed: num('Crawl speed', 6, 1, 20, 0.5, 'm/s'),
    crawlSprintSpeed: num('Sprint crawl speed', 11, 1, 40, 0.5, 'm/s'),
    crawlAccel: num('Crawl acceleration', 40, 5, 150, 1, 'm/s²'),
    wallStickDistance: num('Stick distance', 0.05, 0, 0.2, 0.01, 'm'),
    wallRunCarry: num('Wall run carry', 0.7, 0, 1.5, 0.05, '×', { hint: 'Sprint speed turned upward' }),
    wallJumpOut: num('Wall jump out', 10, 0, 40, 0.5, 'm/s'),
    wallJumpUp: num('Wall jump up', 12, 0, 40, 0.5, 'm/s'),
    wallJumpAim: num('Wall jump aim', 6, 0, 30, 0.5, 'm/s', { hint: 'Toward the look direction' }),
    zipJumpWindow: num('Zip jump window', 0.3, 0, 1, 0.01, 's'),
    zipJumpBonus: num('Zip jump bonus', 10, 0, 40, 0.5, 'm/s'),
    mantleUpSpeed: num('Mantle up', 9, 0, 30, 0.5, 'm/s'),
    mantleForwardSpeed: num('Mantle forward', 5, 0, 20, 0.5, 'm/s'),
    mantleReach: num('Mantle ledge depth', 2, 0.5, 5, 0.1, 'm', { hint: 'Below the feet' }),
    wallLoseTime: num('Lose wall after', 0.1, 0, 0.5, 0.01, 's'),
    wallReattachCooldown: num('Reattach cooldown', 0.25, 0, 1, 0.01, 's'),
    wallRefillsAirMoves: bool('Refill air moves', true, { hint: 'On touching a wall' }),
    wallDropSpeed: num('Drop-off speed', 3, 0, 15, 0.5, 'm/s', { hint: 'Ctrl lets go' }),
    wallTurnSharpness: num('Corner blend', 15, 1, 60, 1, '1/s'),
    wallProbeReach: num('Wall probe reach', 0.4, 0.1, 1.5, 0.05, 'm', { hint: 'Beyond the body' }),
  },
});

export type WallCrawlTuning = SectionValues<typeof wallCrawlSection>;
