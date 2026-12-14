import { bool, choice, defineSection, num, type SectionValues } from '../params';

export const debugSection = defineSection({
  id: 'debug',
  label: 'Debug',
  scope: 'common',
  order: 40,
  collapsed: false,
  params: {
    showHud: bool('Show HUD (F2)', false),
    showSpeedGraph: bool('Show speed graph', true),
    drawEnabled: bool('Debug draw (F3)', false),
    showVelocity: bool('Draw velocity', true),
    showCapsule: bool('Draw capsule', true),
    showGroundProbe: bool('Draw ground probe', true),
    showAnchors: bool('Draw anchors', true),
    showCollisionNormals: bool('Draw collision normals', true),
    showTether: bool('Show web tether', true),
    timeScale: num('Time scale', 1, 0.05, 2, 0.05, '×'),
    fpsCap: choice('FPS cap', 'off', ['off', '30', '45', '60']),
    // Temporary (T2): drives the placeholder cube. Removed in T5.
    testSpin: num('Test cube spin', 90, 0, 720, 5, 'deg/s'),
  },
});

export type DebugTuning = SectionValues<typeof debugSection>;
