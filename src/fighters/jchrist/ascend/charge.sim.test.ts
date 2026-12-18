import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { SwordCharge } from './SwordCharge';
import { swordSection, type SwordTuning } from './swordTuning';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.sword')!
    .values as unknown as SwordTuning;
  const tap = (code: string) => { sim.input.press(code); sim.step(); sim.input.release(code); sim.step(); };
  sim.place(0, 0, 0);
  const draw = () => { tap('Digit4'); sim.run(8); };
  const events: string[] = [];
  sim.events.on('ability:used', (e) => e.variant && events.push(e.variant));
  return { sim, module, t, tap, draw, events };
}

describe('sword movement profile', () => {
  it('draws into higher, hangier jumps and stows back to his own', () => {
    const { sim, t, tap, draw } = setup();
    const own = sim.fighter.motor.tuning.air.gravity;
    tap('Digit4');
    expect(sim.fighter.motor.tuning.air.gravity).toBe(t.swordGravity);
    expect(sim.fighter.motor.tuning.air.jumpVelocity).toBe(t.swordJumpVelocity);
    expect(t.swordGravity).toBeLessThan(own);
    sim.run(8);
    tap('Digit4'); // stow
    expect(sim.fighter.motor.tuning.air.gravity).toBe(own);
    void draw;
  });

  it('a respawn drops the profile with the sword', () => {
    const { sim, t, tap } = setup();
    const own = sim.fighter.motor.tuning.air.gravity;
    tap('Digit4');
    sim.run(1);
    expect(sim.fighter.motor.tuning.air.gravity).toBe(t.swordGravity);
    sim.fighter.respawn();
    expect(sim.fighter.motor.tuning.air.gravity).toBe(own);
  });

  it('reads the live value, so the panel moves it', () => {
    const { sim, t, tap } = setup();
    tap('Digit4');
    t.swordGravity = 20;
    expect(sim.fighter.motor.tuning.air.gravity).toBe(20);
  });
});

describe('sprint-jump orbs', () => {
  function sprintJump(sim: ReturnType<typeof setup>['sim'], sprint: boolean) {
    sim.hold('move.forward');
    if (sprint) sim.hold('sprintDodge');
    sim.run(2.5);
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
  }

  it('go up on a sprint jump with the sword drawn, with a little extra lift, and pop when he lands', () => {
    const { sim, module, t, draw, events } = setup();
    draw();
    sprintJump(sim, true);
    expect(module.charge.orbs).toBe(true);
    expect(module.statusTag()).toBe('CHARGED');
    expect(events).toContain('orbs');
    expect(sim.motor.velocity.y).toBeGreaterThan(t.swordJumpVelocity - 2);
    sim.releaseAll();
    sim.run(6);
    expect(sim.motor.snapshot.grounded).toBe(true);
    expect(module.charge.orbs).toBe(false);
    expect(events).toContain('orbsPop');
  });

  it('do not appear for a plain or a walking jump', () => {
    const { sim, module, draw } = setup();
    draw();
    sprintJump(sim, false);
    expect(module.charge.orbs).toBe(false);
  });

  it('do not appear without the sword', () => {
    const { sim, module } = setup();
    sprintJump(sim, true);
    expect(module.charge.orbs).toBe(false);
  });
});

describe('air charge', () => {
  it('fills over slamChargeTime in the air once the delay has passed, and a landing empties it', () => {
    const { sim, module, t, draw } = setup();
    draw();
    sim.hold('jump');
    sim.run(0.1);
    sim.release('jump');
    let seenCharging = false;
    let full = -1;
    let at = 0;
    sim.run(5, () => {
      at += 1 / 60;
      if (module.charge.charging) seenCharging = true;
      if (full < 0 && module.charge.airCharge >= 1) full = at;
    });
    expect(seenCharging).toBe(true);
    expect(full).toBeGreaterThan(t.slamChargeTime); // the delay plus the fill, measured from the jump press
    expect(sim.motor.snapshot.grounded).toBe(true);
    expect(module.charge.airCharge).toBe(0);
  });
});

describe('SwordCharge (pure)', () => {
  const t = Object.fromEntries(Object.entries(swordSection.params).map(([k, p]) => [k, p.def])) as unknown as SwordTuning;

  it('starts after the delay, fills linearly, and a chop or spin empties it but keeps the orbs', () => {
    const c = new SwordCharge(t);
    c.jumped(true, 12, 13);
    c.tick(0.05, true, true, false);
    expect(c.charging).toBe(false);
    for (let i = 0; i < 30; i++) c.tick(1 / 60, true, true, false);
    expect(c.charging).toBe(true);
    expect(c.airCharge).toBeGreaterThan(0.3);
    c.tick(1 / 60, true, false, true); // a chop
    expect(c.airCharge).toBe(0);
    expect(c.charging).toBe(false);
    expect(c.orbs).toBe(true);
  });

  it('needs sprint and 0.8 of sprint speed for the orbs, and a landing right at takeoff does not pop them', () => {
    const c = new SwordCharge(t);
    expect(c.jumped(false, 13, 13)).toBe(false);
    expect(c.jumped(true, 9, 13)).toBe(false);
    expect(c.jumped(true, 10.5, 13)).toBe(true);
    expect(c.landed()).toBe(false); // still the takeoff
    c.tick(0.3, true, false, false);
    expect(c.landed()).toBe(true);
    expect(c.orbs).toBe(false);
  });

  it('a Slam or a Pound takes the orbs', () => {
    const c = new SwordCharge(t);
    c.jumped(true, 13, 13);
    expect(c.consumeOrbs()).toBe(true);
    expect(c.consumeOrbs()).toBe(false);
  });
});
