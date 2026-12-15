// How animation behaves. Joint angles live with the poses; these are the knobs.
import { defineSection, num, type SectionValues } from '../config/params';

export const animationSection = defineSection({
  id: 'anim', label: 'Animation', scope: 'fighter', order: 60, collapsed: true,
  params: {
    poseSharpness: num('Pose blend', 18, 4, 60, 1, '1/s'),
    strideLength: num('Stride length', 3, 0.5, 8, 0.1, 'm', { hint: 'Distance per run cycle' }),
    bankPerAccel: num('Bank into turns', 0.25, 0, 1, 0.01, 'deg per m/s²'),
    bankMax: num('Max bank', 20, 0, 45, 1, 'deg'),
    squashPerImpact: num('Landing squash', 0.006, 0, 0.03, 0.001, 'per m/s'),
    squashRecovery: num('Squash recovery', 25, 1, 60, 1, '1/s'),
    swingTiltMax: num('Swing body tilt', 75, 0, 90, 1, 'deg', { hint: 'Toward the rope' }),
    swingTiltSharpness: num('Swing tilt blend', 10, 1, 40, 1, '1/s'),
    swingUpswingSpeed: num('Full upswing at', 14, 2, 40, 1, 'm/s', { hint: 'Rise speed for the full pose' }),
    swingTuckArc: num('Leg tuck arc', 40, 5, 90, 1, 'deg', { hint: 'Rope angle where legs tuck' }),
    crawlStride: num('Crawl stride', 1.7, 0.5, 5, 0.1, 'm', { hint: 'Distance per crawl cycle' }),
    crawlTurnSharpness: num('Crawl heading blend', 10, 1, 40, 1, '1/s'),
    crawlInset: num('Crawl wall inset', 0.2, 0, 0.4, 0.01, 'm', { hint: 'Model toward the wall' }),
    shotHoldTime: num('Shot arm time', 0.18, 0.05, 0.6, 0.01, 's'),
    shotRecoil: num('Shot recoil', 0.3, 0, 1, 0.05),
    throwTime: num('Bomb throw time', 0.35, 0.1, 1, 0.05, 's'),
    signalArmTime: num('Drone signal time', 0.45, 0.1, 1.5, 0.05, 's'),
    yankArmTime: num('Yank arm time', 0.35, 0.1, 1, 0.01, 's'),
    somersaultDuration: num('Air roll somersault', 0.35, 0.1, 1, 0.01, 's'),
    corkscrewDurationScale: num('Slide jump corkscrew', 1.2, 0.5, 3, 0.05, '× flip'),
    flourishSpeed: num('Release flourish speed', 20, 0, 60, 1, 'm/s'),
    scarfLift: num('Scarf lift', 85, 0, 140, 1, 'deg', { hint: 'At full speed' }),
    scarfFullSpeed: num('Scarf full speed', 22, 5, 60, 1, 'm/s'),
  },
});

export type AnimationTuning = SectionValues<typeof animationSection>;
