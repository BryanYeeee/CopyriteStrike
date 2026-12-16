import { num, type SectionValues } from '../../config/params';

export const elementMovementSection = {
  id: 'elementMovement', label: 'Element movement', scope: 'fighter', order: 36, collapsed: true,
  params: {
    airRun: num('Air run and sprint', 1.15, 0.5, 2, 0.01, '×'),
    airAgility: num('Air acceleration and grip', 1.3, 0.5, 3, 0.05, '×'),
    airJump: num('Air ground jump', 1.25, 1, 2, 0.05, '×'),
    fireSprint: num('Fire sprint', 1.4, 1, 3, 0.05, '×'),
    fireAccel: num('Fire sprint acceleration', 1.7, 1, 3, 0.05, '×'),
    fireJump: num('Fire rise speed', 1.2, 1, 2, 0.05, '×'),
    waterSlideBoost: num('Water slide boost and cap', 1.25, 1, 2, 0.05, '×'),
    waterSlideFriction: num('Water slide friction', 0.75, 0.1, 1, 0.05, '×'),
    earthRun: num('Earth run and sprint', 0.85, 0.4, 1, 0.05, '×'),
  },
} as const;
export type ElementMovementTuning = SectionValues<typeof elementMovementSection>;

const ratio = (label: string, value: number) => num(label, value, 0.05, 8, 0.05, '×');
const seconds = (label: string, value: number) => num(label, value, 0.05, 60, 0.05, 's');
const damage = (label: string, value: number) => num(label, value, 0, 100, 0.25, '%');
const meters = (label: string, value: number) => num(label, value, 0.1, 120, 0.1, 'm');

export const attackSection = {
  id: 'elements', label: 'Element combat', scope: 'fighter', order: 37, collapsed: false,
  params: {
    hold: seconds('Hold threshold', 0.18),
    airDamage: damage('Windburst damage', 4),
    windKnockback: num('Windburst base knockback', 20, 0, 50, 0.5, 'm/s'),
    waterDamage: damage('Water ball damage', 7),
    earthDamage: damage('Boulder damage', 10),
    fireDamage: damage('Fireball damage', 13),
    airBurnBonus: ratio('Windburst versus burn', 1.5),
    waterSlow: ratio('Water slow', 0.25),
    slowDuration: seconds('Slow duration', 2),
    burnDamage: damage('Burn damage per pulse', 0.75),
    burnInterval: seconds('Burn pulse interval', 0.5),
    burnDuration: seconds('Burn duration', 3),
    waterRate: ratio('Water shots per second', 6),
    earthRate: ratio('Earth shots per second', 3),
    fullCharge: seconds('Fire charge time', 1),
    chargeDamageMin: damage('Charged fire damage', 16),
    chargeDamageMax: damage('Full charge damage', 24),
    chargeRadiusMin: meters('Charged fire radius', 2),
    chargeRadiusMax: meters('Full charge radius', 4),
    windCharge: seconds('Windburst charge time', 1),
    windSpeed: num('Full upward launch', 26, 5, 40, 0.5, 'm/s'),
    windRange: meters('Windburst shove range', 18),
    windCone: num('Windburst cone width', 80, 10, 150, 1, '°'),
    windPush: num('Full Windburst shove', 36, 0, 60, 0.5, 'm/s'),
  },
} as const;
export type AttackTuning = SectionValues<typeof attackSection>;

export const defenseSection = {
  id: 'defense', label: 'Element defense', scope: 'fighter', order: 38, collapsed: true,
  params: {
    dodgeCooldown: seconds('Air dodge cooldown', 0.9),
    dodgeSpeed: num('Air dodge speed', 32, 1, 40, 0.5, 'm/s'),
    dodgeLift: num('Air dodge upward speed', 10, 1, 25, 0.5, 'm/s'),
    allyHeal: damage('Ally tap heal', 5),
    selfHeal: damage('Self tap heal', 3),
    channelHeal: damage('Ally heal per second', 8),
    healPulse: seconds('Heal pulse interval', 0.25),
    ringDuration: seconds('Ring duration', 3),
    ringCooldown: seconds('Ring cooldown', 6),
    ringRadius: meters('Ring radius', 2.8),
    ringWidth: meters('Ring width', 0.35),
    ringHeight: meters('Ring height', 2.3),
    ringDamage: damage('Ring pulse damage', 2),
    ringInterval: seconds('Ring pulse interval', 0.4),
  },
} as const;
export type DefenseTuning = SectionValues<typeof defenseSection>;

export const wallSection = {
  id: 'wall', label: 'Earth wall', scope: 'fighter', order: 39, collapsed: true,
  params: {
    width: meters('Width', 6), height: meters('Height', 4.5), thickness: meters('Thickness', 0.65),
    offset: meters('Open-air placement reach', 3.4), health: num('Segment health', 50, 1, 500, 1, 'HP'),
    speed: num('Wall travel speed', 10, 1, 20, 0.5, 'm/s'),
    movingLifetime: seconds('Full-health movement lifetime', 10),
    earthShove: meters('Earth shove distance', 4), airShove: meters('Air tap shove distance', 1.5),
    windBonus: num('Full charge extra travel', 2, 0, 20, 0.1, 'm'),
  },
} as const;
export type WallTuning = SectionValues<typeof wallSection>;

export const techniqueSection = {
  id: 'technique', label: 'Element techniques', scope: 'fighter', order: 40, collapsed: true,
  params: {
    diveSpeed: num('Glider dive speed limit', 34, 10, 60, 1, 'm/s'),
    glideFallSpeed: num('Glide descent speed', 3, 1, 10, 0.25, 'm/s'),
    glideSpeed: num('Glide travelling speed', 12, 4, 25, 0.5, 'm/s'),
    rootDuration: seconds('Blood root duration', 0.65),
    bloodDamage: damage('Blood damage per pulse', 0.5),
    bloodInterval: seconds('Blood pulse interval', 0.25),
  },
} as const;
export type TechniqueTuning = SectionValues<typeof techniqueSection>;

export const supportSection = {
  id: 'support', label: 'Team support', scope: 'fighter', order: 41, collapsed: true,
  params: {
    gangDuration: seconds('G44NG duration', 7),
    gangCooldown: seconds('G44NG cooldown', 16),
    revealDuration: seconds('Soul vision duration', 6),
    revealCooldown: seconds('Soul vision cooldown', 18),
    speed: ratio('Air team speed bonus', 0.25),
    regen: damage('Water team regen per second', 3),
    offense: ratio('Fire team damage bonus', 0.25),
    buffer: damage('Earth team damage buffer', 12),
  },
} as const;
export type SupportTuning = SectionValues<typeof supportSection>;
