// The HUD's movement lines (docs/tuning-and-debug.md §7). Built only when the HUD asks.
import type { Fighter } from '../fighters/createFighter';
import { AirState } from '../movement/states/AirState';
import type { RollState } from '../movement/states/RollState';
import type { Telemetry } from './Telemetry';

export function movementReadout(fighter: Fighter, telemetry: Telemetry): string {
  const { motor, intents } = fighter;
  const s = motor.snapshot;
  const input = motor.tuning.input;
  const coyote = s.stateId === 'air' ? (motor.state<AirState>('air')?.coyoteLeft(motor) ?? 0) : 0;
  const buffered = (action: 'jump' | 'slide' | 'dodge', window: number) =>
    intents.peek(action, window) ? '●' : '–';

  const lines = [
    `state ${s.stateId} ${s.timeInState.toFixed(2)} s · pose ${s.pose} · profile ${s.profile}` +
      ` · headBlocked ${s.headBlocked ? 'yes' : 'no'}`,
    `speedH ${Math.hypot(s.velocity.x, s.velocity.z).toFixed(1)} m/s · vy ${s.velocity.y.toFixed(1)}` +
      ` · grounded ${s.grounded ? 'yes' : 'no'} · slope ${s.slopeDeg.toFixed(0)}°`,
    `air jumps ${s.airJumpsLeft} · air rolls ${s.airRollsLeft}` +
      ` · wall ${s.wallTouching ? 'yes' : '–'} · coyote ${coyote > 0 ? coyote.toFixed(2) : '–'}` +
      ` · buffered: jump ${buffered('jump', motor.tuning.air.jumpBufferTime)}` +
      ` slide ${buffered('slide', input.actionBufferTime)}` +
      ` dodge ${buffered('dodge', input.actionBufferTime)}`,
    `sprint ${s.sprintConfirmed ? 'confirmed' : s.sprintHeld ? 'held' : '–'}` +
      ` · roll cooldown ${(motor.state<RollState>('roll')?.cooldownLeft(motor) ?? 0).toFixed(2)}`,
  ];
  for (const module of fighter.abilityModules) {
    const line = module.hudLine?.();
    if (line) lines.push(line);
  }
  lines.push(...lastActions(telemetry));
  return lines.join('\n');
}

function lastActions({ jump, slide, roll, swing }: Telemetry): string[] {
  const lines: string[] = [];
  if (jump.done) {
    lines.push(
      `last jump: apex ${jump.apex.toFixed(2)} m · air ${jump.airTime.toFixed(2)} s` +
        ` · dist ${jump.distance.toFixed(1)} m`,
    );
  }
  const parts: string[] = [];
  if (slide.done) {
    parts.push(
      `last slide: ${slide.distance.toFixed(1)} m · ${slide.duration.toFixed(2)} s` +
        ` · ${slide.entrySpeed.toFixed(1)} → ${slide.exitSpeed.toFixed(1)} m/s`,
    );
  }
  if (roll.done) parts.push(`last roll ${roll.distance.toFixed(1)} m`);
  if (parts.length) lines.push(parts.join(' · '));
  if (swing.done) {
    lines.push(
      `last swing: ${swing.duration.toFixed(2)} s · max ${swing.maxSpeed.toFixed(1)}` +
        ` · release ${swing.releaseSpeed.toFixed(1)} m/s`,
    );
  }
  return lines;
}
