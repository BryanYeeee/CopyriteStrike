import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim } from '../../../movement/testHarness';
import type { WebShooterTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup() {
  const sim = createSim();
  const tuning = sim.store.sections({ owner: 'spidass' })
    .find((s) => s.key === 'spidass.webShooter')!.values as unknown as WebShooterTuning;
  const fired: { variant?: string; hand?: string }[] = [];
  sim.events.on('ability:used', ({ ability, variant, hand }) => {
    if (ability === 'spidass.webShooter') fired.push({ variant, hand });
  });
  const flying = (kind: string) =>
    sim.projectiles.all.filter((p) => p.alive && p.kind.id === kind).length;
  sim.place(0, 0, 0);
  return { sim, tuning, fired, flying };
}

/** Jumps, then jumps again in the air. */
function airJump(sim: ReturnType<typeof createSim>) {
  sim.hold('jump');
  sim.run(0.15);
  sim.release('jump');
  sim.run(0.05);
  sim.hold('jump');
  sim.step();
  sim.release('jump');
}

describe('web shooter', () => {
  it('fires on the press and then at the fire rate, from alternating hands', () => {
    const { sim, tuning, fired } = setup();
    sim.hold('ability.primary');
    sim.step();
    expect(fired).toHaveLength(1);
    sim.run(1 - 1 / 60);
    expect(fired.length).toBe(tuning.fireRate);
    expect(fired[0]!.hand).not.toBe(fired[1]!.hand);
    sim.release('ability.primary');
    sim.run(0.5);
    expect(fired.length).toBe(tuning.fireRate);
  });

  it('turns to face a shot aimed behind, and shoots from that side', () => {
    const { sim } = setup();
    sim.look.yaw = Math.PI;
    sim.hold('ability.primary');
    sim.step();
    expect(Math.cos(sim.motor.facingYaw)).toBeCloseTo(-1);
    const web = sim.projectiles.all.find((p) => p.alive)!;
    expect(web.velocity.z).toBeGreaterThan(0);
    expect(web.position.z).toBeGreaterThan(0);
  });

  it('cannot be clicked faster than the fire rate', () => {
    const { sim, tuning, fired } = setup();
    for (let i = 0; i < 30; i++) {
      sim.hold('ability.primary');
      sim.step();
      sim.release('ability.primary');
      sim.step();
    }
    expect(fired.length).toBeLessThanOrEqual(tuning.fireRate + 1);
  });

  it('fans exactly spreadCount webs out of an air jump, once', () => {
    const { sim, tuning, fired, flying } = setup();
    airJump(sim);
    sim.hold('ability.primary');
    sim.run(sim.motor.tuning.air.flipDuration);
    expect(fired).toEqual([{ variant: 'spread', hand: undefined }]);
    expect(flying('webSpread')).toBe(tuning.spreadCount);
    expect(flying('web')).toBe(0); // the held press is used up

    // A second press in the same airtime is an ordinary shot.
    sim.release('ability.primary');
    sim.step();
    sim.hold('ability.primary');
    sim.step();
    expect(fired.filter((f) => f.variant === 'spread')).toHaveLength(1);
    expect(flying('web')).toBe(1);
  });

  it('spreads as the flip ends, not on the press', () => {
    const { sim, tuning, flying } = setup();
    airJump(sim);
    sim.hold('ability.primary');
    sim.step();
    expect(flying('webSpread')).toBe(0);
    sim.run(sim.motor.tuning.air.flipDuration * tuning.spreadTiming);
    expect(flying('webSpread')).toBe(tuning.spreadCount);
  });

  it('ignores a press during a roll', () => {
    const { sim, fired } = setup();
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.05);
    sim.release('sprintDodge');
    sim.step();
    expect(sim.motor.stateId).toBe('roll');
    sim.hold('ability.primary');
    sim.step();
    expect(fired).toHaveLength(0);
  });
});
