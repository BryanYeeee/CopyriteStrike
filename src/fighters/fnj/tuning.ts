import { defineSection, int, num, type SectionValues } from '../../config/params';

export const formationSection = defineSection({
  id: 'formation', label: 'Formation', scope: 'fighter', order: 49, collapsed: true,
  params: {
    spacing: num('Spacing', 1.7, 0.8, 5, 0.05, 'm'),
    laneAngle: num('Lane angle', 45, 0, 90, 1, '°'),
    fanTime: num('Angle opens or closes in', 0.18, 0, 0.6, 0.01, 's'),
    catchUp: num('Partner catch-up speed', 30, 5, 60, 0.5, 'm/s'),
    leash: num('Snap back beyond', 8, 3, 20, 0.5, 'm'),
    cameraScale: num('Camera pull-back', 1, 1, 2, 0.05, '×'),
    jLift: num('View height as J', -0.75, -1.2, 0.5, 0.05, 'm'),
  },
});
export type FormationTuning = SectionValues<typeof formationSection>;

export const swapSection = defineSection({
  id: 'swap', label: 'Swap (1)', scope: 'fighter', order: 50, collapsed: true,
  params: {
    turnTime: num('Camera turn', 0.22, 0, 0.8, 0.01, 's'),
  },
});
export type SwapTuning = SectionValues<typeof swapSection>;

export const vaultSection = defineSection({
  id: 'vault', label: 'Hand launch (double jump)', scope: 'fighter', order: 52, collapsed: true,
  params: {
    loadTime: num('Load', 0.09, 0, 0.3, 0.01, 's'),
    sink: num('Sink', 1.5, 0, 6, 0.1, 'm/s'),
    heaveTime: num('Heave', 0.11, 0.02, 0.4, 0.01, 's'),
    launchSpeed: num('Launch speed', 17, 5, 40, 0.5, 'm/s'),
    boost: num('Push the way you steer', 3, 0, 15, 0.5, 'm/s'),
  },
});
export type VaultTuning = SectionValues<typeof vaultSection>;

export const arsenalSection = defineSection({
  id: 'arsenal', label: 'Sword swap (2)', scope: 'fighter', order: 53, collapsed: true,
  params: {
    swapTime: num('Before the next stroke', 0.16, 0, 0.6, 0.01, 's'),
  },
});
export type ArsenalTuning = SectionValues<typeof arsenalSection>;

export const comboSection = defineSection({
  id: 'combo', label: 'Combo (LMB)', scope: 'fighter', order: 51, collapsed: true,
  params: {
    partnerDelay: num('Partner answers after', 0.5, 0.2, 0.8, 0.01, 'beats'),
    comboGap: num('Pause that resets it', 0.8, 0.1, 3, 0.05, 's'),
    markTime: num('Mark lasts', 3, 0.5, 10, 0.25, 's'),
    turnRate: num('Turn while attacking', 900, 90, 1800, 10, '°/s'),
    bigEveryGrass: int('Big attack every (grass)', 5, 2, 12, 'beats'),
    bigEveryNight: int('Big attack every (night)', 5, 2, 12, 'beats'),
    bigEveryDemon: int('Big attack every (demon)', 3, 2, 12, 'beats'),
    bigEveryJ: int('Big attack every (J leading)', 4, 2, 12, 'beats'),
    bigEveryHeld: int('Big attack every (LMB and RMB held)', 2, 1, 12, 'swings', { hint: 'J spinning the ball or twirling the bat: F’s own swings between his big attacks' }),
    holdTime: num('LMB counts as held after', 0.2, 0, 1, 0.01, 's', { hint: 'F leading: taps get ordinary attacks only; J’s big attack waits for a hold' }),
    swapPause: num('Pause after a big attack', 0.3, 0, 1, 0.01, 's', { hint: 'The leader holds off this long: the moment to press 2, or RMB as J' }),
    lunge: num('Lunge', 0.8, 0, 3, 0.05, 'm'),
    chaseLunge: num('Lunge at a set-up enemy', 4.5, 0, 10, 0.1, 'm'),
    airGravity: num('Fall gravity while striking', 0.45, 0, 1, 0.05, '×'),
    leadArc: num('Leader arc, each side', 60, 10, 180, 5, '°'),
    laneArc: num('Partner arc, each side', 45, 10, 180, 5, '°'),
    punchReach: num('Punch reach', 4.5, 1, 12, 0.05, 'm'),
    punchDamage: num('Punch damage', 2.5, 0, 25, 0.25, '%'),
  },
});
export type ComboTuning = SectionValues<typeof comboSection>;

export const nightSection = defineSection({
  id: 'night', label: 'Night sword', scope: 'fighter', order: 55, collapsed: true,
  params: {
    reach: num('Reach', 3, 1, 10, 0.05, 'm'),
    curseMax: int('Most curse stacks', 8, 1, 20),
    curseTime: num('Curse lasts', 5, 0.5, 20, 0.25, 's'),
    curseInterval: num('Curse ticks every', 0.5, 0.1, 2, 0.05, 's'),
    hammerRange: num('Hammer: grab range', 7, 1, 15, 0.25, 'm'),
    hammerGrab: num('Hammer: reach out', 0.3, 0.05, 1, 0.01, 's'),
    hammerPull: num('Hammer: pull in', 0.12, 0, 0.6, 0.01, 's'),
    hammerSlam: num('Hammer: slam', 0.16, 0.02, 0.6, 0.01, 's'),
    hammerPlace: num('Hammer: puts them ahead of F', 2, 1, 5, 0.1, 'm'),
    hammerDamage: num('Hammer damage', 7, 0, 40, 0.5, '%'),
    hammerStun: num('Hammer stun', 0.85, 0.1, 3, 0.05, 's'),
    hasteCast: num('Haste cast', 0.35, 0, 1.5, 0.01, 's'),
    hasteTime: num('Haste lasts', 7, 0.5, 20, 0.25, 's'),
    hasteRate: num('Haste attack speed', 1.6, 1, 3, 0.05, '×'),
  },
});
export type NightTuning = SectionValues<typeof nightSection>;

export const demonSection = defineSection({
  id: 'demon', label: 'Demon sword', scope: 'fighter', order: 56, collapsed: true,
  params: {
    reach: num('Reach', 3.9, 1, 10, 0.05, 'm'),
    arc: num('Arc, each side', 75, 10, 180, 5, '°'),
    punchGap: num('Between J’s two punches', 0.2, 0.05, 0.6, 0.01, 's'),
    batRange: num('Bat: reach', 6, 1, 15, 0.25, 'm'),
    batTwirl: num('Bat: twirl', 0.25, 0, 1, 0.01, 's'),
    batLift: num('Bat: leg lift', 0.15, 0, 0.6, 0.01, 's'),
    batSwing: num('Bat: swing', 0.12, 0.02, 0.6, 0.01, 's'),
    batDamage: num('Bat damage', 8, 0, 40, 0.5, '%'),
    batSpeed: num('Bat: flight speed', 90, 5, 250, 1, 'm/s'),
    batStun: num('Bat stun', 0.7, 0.1, 3, 0.05, 's'),
    cleaveMin: num('Cleave: shortest hold', 0.35, 0.05, 2, 0.05, 's'),
    cleaveCharge: num('Cleave: full charge', 1, 0.1, 4, 0.05, 's'),
    cleaveSwing: num('Cleave: swing', 0.14, 0.02, 0.6, 0.01, 's'),
    cleaveRecovery: num('Cleave: recovery', 0.35, 0, 1.5, 0.05, 's'),
    cleaveLength: num('Cleave: length', 6, 1, 20, 0.25, 'm'),
    cleaveWidth: num('Cleave: half width', 1, 0.2, 4, 0.1, 'm'),
    cleaveSpeed: num('Cleave: crack speed', 40, 5, 120, 1, 'm/s'),
    cleaveDamage: num('Cleave damage', 14, 0, 60, 0.5, '%'),
    cleaveFull: num('Cleave damage, charged', 24, 0, 80, 0.5, '%'),
    cleavePop: num('Cleave pop', 14, 0, 40, 0.5, 'm/s'),
    cleavePopFull: num('Cleave pop, charged', 19, 0, 50, 0.5, 'm/s'),
  },
});
export type DemonTuning = SectionValues<typeof demonSection>;

export const grassSection = defineSection({
  id: 'grass', label: 'Grass sword', scope: 'fighter', order: 54, collapsed: true,
  params: {
    reach: num('Reach', 35, 1, 80, 0.5, 'm'),
    arc: num('Arc, each side', 50, 10, 180, 5, '°'),
    tipZone: num('Tip zone', 6.5, 0, 30, 0.1, 'm', { hint: 'The last stretch of the reach, where it cracks' }),
    tipDamage: num('Tip damage', 8, 0, 40, 0.5, '%'),
    tipBase: num('Tip knockback', 7, 0, 40, 0.5, 'm/s'),
    tipGrowth: num('Tip knockback growth', 18, 0, 80, 1, 'm/s'),
    tipAngle: num('Tip launch angle', 30, 0, 90, 1, '°'),
    orbitRadius: num('Ball: whirl radius', 2.4, 0.5, 8, 0.1, 'm'),
    orbitTick: num('Ball: time between hits', 0.3, 0.05, 2, 0.01, 's'),
    orbitDamage: num('Ball damage', 1.5, 0, 20, 0.25, '%'),
    flailRange: num('Flail: range', 45, 2, 100, 0.5, 'm'),
    flailWind: num('Flail: wind-up', 0.2, 0, 1, 0.01, 's'),
    flailSpeed: num('Flail: speed', 110, 5, 250, 1, 'm/s'),
    flailDamage: num('Flail damage', 6, 0, 40, 0.5, '%'),
    flailStun: num('Flail stun', 0.5, 0.1, 3, 0.05, 's'),
    flailPlace: num('Flail: lands ahead of F', 2, 0.5, 6, 0.1, 'm'),
    snareRange: num('Snare: range', 45, 2, 100, 0.5, 'm'),
    snareAssist: num('Snare: aim assist', 12, 0, 40, 1, '°'),
    snareLash: num('Snare: time to wrap', 0.14, 0.02, 0.6, 0.01, 's'),
    snareTap: num('Snare: tap time', 0.2, 0.05, 0.5, 0.01, 's', { hint: 'Let go sooner than this to yank them to J instead' }),
    snareLift: num('Snare: lift', 0.9, 0, 4, 0.1, 'm'),
    snareLiftTime: num('Snare: lift time', 0.14, 0, 0.6, 0.01, 's'),
    slamSpeed: num('Slam: speed', 30, 5, 100, 1, 'm/s'),
    slamDamage: num('Slam damage', 8, 0, 40, 0.5, '%'),
    slamStun: num('Slam stun', 0.4, 0, 3, 0.05, 's'),
    maxHold: num('Snare: longest hold', 0, 0, 20, 0.5, 's', { hint: '0: no limit' }),
    yankDamage: num('Yank damage', 3, 0, 40, 0.5, '%'),
    yankSpeed: num('Yank: speed', 110, 5, 250, 1, 'm/s'),
    yankPlace: num('Yank: how far from J', 1.6, 0.5, 5, 0.1, 'm'),
    yankStun: num('Yank stun', 0.4, 0, 3, 0.05, 's'),
    snareMiss: num('Snare: miss', 0.35, 0.05, 1, 0.01, 's'),
    snareRecovery: num('Snare: recovery', 0.12, 0, 1, 0.01, 's'),
  },
});
export type GrassTuning = SectionValues<typeof grassSection>;

/** J's hand-aimed RMBs, and what F does to serve them (§10). */
export const flurrySection = defineSection({
  id: 'flurry', label: 'J: RMB', scope: 'fighter', order: 57, collapsed: true,
  params: {
    spinGrow: num('Ball: full size after', 0.6, 0, 3, 0.05, 's'),
    spinMin: num('Ball: shortest spin', 0.12, 0, 1, 0.01, 's'),
    spinTick: num('Ball: time between hits', 0.2, 0.05, 1, 0.01, 's'),
    spinDamage: num('Ball: spin damage', 2, 0, 20, 0.25, '%'),
    spinRadius: num('Ball: spin radius', 2.6, 0.5, 8, 0.1, 'm'),
    throwDamage: num('Ball: throw damage', 10, 0, 50, 0.5, '%', { hint: 'At full size; a flick does half' }),
    throwBase: num('Ball: throw knockback', 8, 0, 40, 0.5, 'm/s'),
    throwGrowth: num('Ball: throw knockback growth', 22, 0, 80, 1, 'm/s'),
    throwAngle: num('Ball: throw launch angle', 30, 0, 90, 1, '°'),
    throwRange: num('Ball: throw range', 45, 2, 100, 0.5, 'm'),
    throwSpeed: num('Ball: throw speed', 110, 5, 250, 1, 'm/s'),
    throwAssist: num('Ball: aim assist', 6, 0, 40, 1, '°'),
    grabRange: num('Hammer: grab range', 16, 1, 40, 0.5, 'm'),
    grabAssist: num('Hammer: aim assist', 10, 0, 40, 1, '°'),
    grabTime: num('Hammer: reach out', 0.18, 0.02, 1, 0.01, 's'),
    grabDamage: num('Hammer damage', 9, 0, 40, 0.5, '%'),
    grabStun: num('Hammer stun', 1.2, 0.1, 3, 0.05, 's', { hint: 'Long enough to press 2 and have F’s demon sword land' }),
    grabSplash: num('Hammer: slam radius', 2, 0, 8, 0.1, 'm'),
    batMin: num('Bat: shortest twirl', 0.12, 0, 1, 0.01, 's'),
    batHold: num('Bat: full power after', 1.2, 0, 4, 0.05, 's'),
    batPower: num('Bat: full power', 1.4, 1, 3, 0.05, '×'),
    batDamage: num('Bat damage', 13, 0, 60, 0.5, '%'),
    batBase: num('Bat knockback', 12, 0, 60, 0.5, 'm/s'),
    batGrowth: num('Bat knockback growth', 34, 0, 120, 1, 'm/s'),
    batAngle: num('Bat launch angle', 32, 0, 90, 1, '°'),
    batReach: num('Bat: reach', 3.4, 1, 10, 0.1, 'm'),
    batArc: num('Bat: arc, each side', 80, 10, 180, 5, '°'),
    batFollow: num('Bat: recovery', 0.3, 0, 1, 0.01, 's'),
    chaseTime: num('2 after a blow: window', 1.2, 0, 4, 0.05, 's', { hint: 'Press 2 this soon after a bat hit and F snares them out of the air; after a hammer, he cuts them with the demon sword' }),
    chaseRange: num('Bat into grass: range', 60, 2, 150, 1, 'm'),
    popWind: num('F’s pop: wind-up', 0.14, 0.05, 1, 0.01, 's'),
    popRange: num('F’s pop: range', 30, 1, 80, 0.5, 'm'),
    popDamage: num('F’s pop: damage', 6, 0, 40, 0.5, '%'),
    popPlace: num('F’s pop: how far from J', 2, 0.5, 5, 0.1, 'm'),
    popHeight: num('F’s pop: starts how high', 0.3, 0, 4, 0.1, 'm'),
    popSpeed: num('F’s pop: speed', 24, 5, 100, 1, 'm/s'),
    popUp: num('F’s pop: goes up at', 11, 0, 30, 0.5, 'm/s'),
    popStun: num('F’s pop: stun', 0.95, 0.1, 3, 0.05, 's'),
    popPause: num('F’s pop: J waits', 0.45, 0, 1.5, 0.01, 's', { hint: 'The moment for RMB, before J punches on' }),
  },
});
export type FlurryTuning = SectionValues<typeof flurrySection>;

export const punchSection = defineSection({
  id: 'doublePunch', label: 'Aww Yeah punch (3)', scope: 'fighter', order: 58, collapsed: true,
  params: {
    length: num('Length', 8, 1, 30, 0.25, 'm'),
    width: num('Width', 3.2, 0.5, 12, 0.1, 'm'),
    damage: num('Damage', 14, 0, 60, 0.5, '%'),
    base: num('Knockback', 22, 0, 60, 0.5, 'm/s'),
    growth: num('Knockback growth', 52, 0, 120, 1, 'm/s'),
    angle: num('Launch angle', 30, 0, 90, 1, '°'),
    windup: num('Fist bump and wind-up', 0.2, 0.05, 1, 0.01, 's'),
    strike: num('Strike', 0.06, 0.02, 0.5, 0.01, 's'),
    pose: num('Hold the pose', 0.55, 0, 2, 0.01, 's'),
    recovery: num('Celebration jump', 0.5, 0, 1, 0.01, 's'),
    shake: num('Camera shake', 26, 0, 80, 1, '%', { hint: 'As a hit of this damage would' }),
    cooldown: num('Cooldown', 6, 0, 60, 0.5, 's'),
  },
});
export type PunchTuning = SectionValues<typeof punchSection>;
