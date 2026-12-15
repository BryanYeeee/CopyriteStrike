/** Fixed simulation rate. Everything is expressed in seconds, so this can be raised. */
export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;
/** Most ticks one frame may run before the remaining sim time is dropped. */
export const MAX_STEPS = 5;
/** Longest frame the loop accounts for (s), e.g. after a background tab. */
export const MAX_FRAME_DT = 0.25;

export const STORAGE_KEYS = {
  tuning: 'copyrite-strike:tuning:v1',
  panel: 'copyrite-strike:panel:v1',
  stickyNoteSeen: 'copyrite-strike:sticky-note:v1',
  selectedFighter: 'copyrite-strike:fighter:v1',
} as const;

export const TUNING_SAVE_DEBOUNCE_MS = 250;
export const HUD_INTERVAL = 0.1;
/** Falling below this height respawns (m). */
export const KILL_HEIGHT = -30;
