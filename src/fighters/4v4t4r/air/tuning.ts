import { num, type SectionValues } from '../../../config/params';

export const airSection = {
  id: 'airKit', label: 'Air element', scope: 'fighter', order: 37, collapsed: false,
  params: {
    jetThrust: num('Jet thrust', 38, 10, 80, 1, 'm/s²'),
    jetRiseMax: num('Jet rise speed cap', 10, 1, 30, 0.5, 'm/s'),
    jetFuel: num('Jet fuel', 2.55, 0.2, 5, 0.1, 's'),
    jetDelay: num('Held jump to jet delay', 0.22, 0, 0.6, 0.01, 's'),
    jetAirAccel: num('Jet air acceleration', 1.2, 0.5, 3, 0.05, '×'),
    ballSpeedMin: num('Scooter ball minimum speed', 18, 5, 40, 0.5, 'm/s'),
    ballLife: num('Scooter ball life', 1, 0.2, 3, 0.05, 's'),
    ballRadius: num('Scooter ball radius', 1.2, 0.2, 3, 0.05, 'm'),
    ballDamage: num('Scooter ball damage', 4, 0, 12, 0.25, '%'),
    ballLaunch: num('Scooter ball launch', 22, 0, 50, 0.5, 'm/s'),
    ballAngle: num('Scooter ball launch angle', 30, 0, 80, 1, '°'),
    ballStun: num('Scooter ball hitstun', 0.4, 0, 1.5, 0.05, 's'),
    ballRecoil: num('Backflip speed off the ball', 10, 0, 30, 0.5, 'm/s'),
    scooterCamera: num('Camera pull-back on the scooter', 1.55, 1, 2.5, 0.05, '×'),
    ballCooldown: num('Scooter ball cooldown', 0.8, 0, 3, 0.05, 's'),
    glideSpeed: num('Glide travelling speed', 18, 4, 40, 0.5, 'm/s'),
    glideFallSpeed: num('Glide descent speed', 3, 1, 10, 0.25, 'm/s'),
    diveSpeed: num('Glider dive speed limit', 42, 10, 80, 1, 'm/s'),
  },
} as const;
export type AirTuning = SectionValues<typeof airSection>;
