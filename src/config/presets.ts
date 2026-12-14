/** Multipliers on the active fighter's effective defaults (docs/tuning-and-debug.md §3). */
export interface Preset {
  id: string;
  label: string;
  /** section id → param → multiplier. Sections a fighter lacks are skipped. */
  multipliers: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

export const PRESETS: readonly Preset[] = [
  { id: 'default', label: 'Default', multipliers: {} },
  {
    id: 'fast',
    label: 'Fast',
    multipliers: {
      ground: { runSpeed: 1.3, sprintSpeed: 1.3, groundAccel: 1.3, sprintAccel: 1.3 },
      roll: { rollSpeed: 1.25 },
      air: { airAccel: 1.2 },
    },
  },
  {
    id: 'highMomentum',
    label: 'High momentum',
    multipliers: {
      ground: { groundFriction: 0.4, groundDecel: 0.6, groundTurnGrip: 0.7 },
      slide: { slideFriction: 0.5 },
      air: { airFriction: 0.3 },
      webSwing: { swingDrag: 0.3 },
    },
  },
  {
    id: 'lowGravity',
    label: 'Low gravity',
    multipliers: {
      air: { gravity: 0.5, fallGravityMultiplier: 0.8, maxFallSpeed: 0.6 },
    },
  },
];
