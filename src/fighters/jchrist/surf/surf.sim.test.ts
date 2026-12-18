import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { SURF_ID, type SurfAbility } from './SurfAbility';
import type { SurfTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup() {
  const sim = createSim({ def: jchrist });
  const surf = sim.fighter.abilityModules.find((m) => m.id === SURF_ID) as SurfAbility;
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.surf')!
    .values as unknown as SurfTuning;
  sim.place(0, 0, 0);
  t.surfEndlessJumps = false; // the counted-jump tests; one test turns it back on
  const tap = () => {
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1');
  };
  const base = sim.motor.baseTuning;
  return { sim, surf, t, tap, base };
}

describe('surf', () => {
  it('mounts, installs the overlay, refills four jumps, and hops', () => {
    const { sim, surf, t, tap, base } = setup();
    tap();
    expect(surf.phase).toBe('mounting');
    expect(sim.fighter.gate.isRunning('surfMount')).toBe(true);
    expect(sim.motor.tuning).toBe(base);
    sim.run(t.surfMountTime + 0.1);
    expect(surf.phase).toBe('riding');
    expect(sim.motor.tuning).not.toBe(base);
    expect(sim.motor.tuning.ground.runSpeed).toBe(t.surfRunSpeed);
    expect(sim.motor.tuning.air.maxAirJumps).toBe(t.surfAirJumps);
    expect(sim.fighter.gate.isRunning('surfMount')).toBe(false);
    expect(sim.fighter.gate.isRunning('surfing')).toBe(true);
    sim.run(0.15);
    expect(sim.motor.position.y).toBeGreaterThan(0.05); // the hop
  });

  it('is faster and floatier than on foot', () => {
    const top = (surfing: boolean) => {
      const { sim, tap, t } = setup();
      if (surfing) {
        tap();
        sim.run(t.surfMountTime + 0.5);
      }
      sim.hold('move.forward', 'sprintDodge');
      sim.run(4);
      return sim.speed();
    };
    expect(top(true)).toBeGreaterThan(top(false) + 3);
  });

  it('gives a ground jump and three air jumps, refilled on landing', () => {
    const { sim, surf, t, tap } = setup();
    tap();
    sim.run(t.surfMountTime + 1.5); // up and down from the hop
    expect(sim.motor.snapshot.grounded).toBe(true);
    let jumps = 0;
    sim.events.on('movement:jumped', () => jumps++);
    sim.events.on('movement:airJumped', () => jumps++);
    for (let i = 0; i < 4; i++) {
      sim.hold('jump');
      sim.run(0.1);
      sim.release('jump');
      sim.run(0.15);
    }
    expect(jumps).toBe(4);
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    expect(jumps).toBe(4); // a fifth does nothing
    sim.run(4);
    expect(sim.motor.snapshot.grounded).toBe(true);
    expect(sim.motor.airJumpsLeft).toBe(t.surfAirJumps);
    expect(surf.phase).toBe('riding');
  });

  it('4 again gets off on the ground: base profile, one jump, cooldown', () => {
    const { sim, surf, t, tap, base } = setup();
    tap();
    sim.run(t.surfMountTime + 1.5);
    tap();
    sim.step();
    expect(surf.phase).toBe('off');
    expect(sim.motor.tuning).toBe(base);
    expect(sim.fighter.gate.isRunning('surfing')).toBe(false);
    expect(sim.motor.airJumpsLeft).toBeLessThanOrEqual(base.air.maxAirJumps);
    tap();
    expect(surf.phase).toBe('off'); // in cooldown
    sim.run(t.surfCooldown + 0.2);
    tap();
    expect(surf.phase).toBe('mounting');
  });

  it('4 again in the air waits for landing, never cutting the arc', () => {
    const { sim, surf, t, tap } = setup();
    tap();
    sim.run(t.surfMountTime + 1.5);
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    sim.run(0.1);
    expect(sim.motor.snapshot.grounded).toBe(false);
    tap();
    sim.step();
    expect(surf.phase).toBe('ending');
    expect(sim.motor.tuning.air.gravity).toBe(t.surfGravity);
    sim.run(3);
    expect(surf.phase).toBe('off');
  });

  it('expiry in the air ends at the grace at the latest', () => {
    const { sim, surf, t, tap, base } = setup();
    sim.motor.teleport(new Vector3(0, 200, 0));
    tap();
    sim.run(t.surfMountTime + 0.1);
    expect(surf.phase).toBe('riding');
    tap();
    sim.step();
    expect(surf.phase).toBe('ending');
    sim.run(t.surfExitGrace + 0.2);
    expect(surf.phase).toBe('off');
    expect(sim.motor.tuning).toBe(base);
  });

  it('respawn restores the base profile and jump count at once', () => {
    const { sim, surf, t, tap, base } = setup();
    tap();
    sim.run(t.surfMountTime + 0.5);
    sim.fighter.respawn();
    expect(surf.phase).toBe('off');
    expect(sim.motor.tuning).toBe(base);
    expect(sim.motor.airJumpsLeft).toBe(base.air.maxAirJumps);
    expect(sim.fighter.gate.isRunning('surfing')).toBe(false);
  });

  it('blocks the book, flask and Ascend while mounting; Ascend while surfing only', () => {
    const { sim, t, tap } = setup();
    tap();
    const gate = sim.fighter.gate;
    expect(gate.allows('book') || gate.allows('flask') || gate.allows('ascend')).toBe(false);
    sim.run(t.surfMountTime + 0.1);
    expect(gate.allows('book')).toBe(true);
    expect(gate.allows('flask')).toBe(true);
    expect(gate.allows('ascend')).toBe(false);
    expect(gate.allows('breakdance')).toBe(false);
  });

  it('shows jump pips and the timer only while surfing, and Ctrl reads Carve', () => {
    const { sim, t, tap } = setup();
    const f = sim.fighter;
    expect(f.jumpPips()).toBeNull();
    expect(f.abilityStatus('d1')!.timer).toBeUndefined();
    tap();
    sim.run(t.surfMountTime + 1.5);
    expect(f.jumpPips()).toEqual({ left: 1 + t.surfAirJumps, total: 1 + t.surfAirJumps });
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    sim.run(0.1);
    expect(f.jumpPips()!.left).toBe(t.surfAirJumps);
    expect(f.abilityStatus('d1')!.timer).toBeGreaterThan(t.surfDuration - 4);
    expect(f.controlHint('slide')).toBe('Carve');
    sim.run(5);
    tap();
    sim.run(3);
    expect(f.jumpPips()).toBeNull();
    expect(f.controlHint('slide')).not.toBe('Carve');
  });

  it('endless jumps: the profile never runs out, and the pips show it', () => {
    const { sim, t, tap } = setup();
    t.surfEndlessJumps = true;
    tap();
    sim.run(t.surfMountTime + 1.5);
    expect(sim.fighter.jumpPips()!.total).toBe(Infinity);
    let jumps = 0;
    sim.events.on('movement:airJumped', () => jumps++);
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    for (let i = 0; i < 12; i++) {
      sim.run(0.1);
      sim.hold('jump');
      sim.run(0.1);
      sim.release('jump');
    }
    expect(jumps).toBeGreaterThanOrEqual(10);
    expect(sim.motor.airJumpsLeft).toBe(Infinity);
  });
});
