import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { ASCEND_ID, type AscendAbility } from './AscendAbility';
import { SLAM_IMPACT_ID, slamScale } from './slamImpact';
import { SLAM_STATE } from './SwordSlamState';
import type { SwordTuning } from './swordTuning';

beforeAll(async () => { await RAPIER.init(); });

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const module = sim.fighter.abilityModules.find((m) => m.id === ASCEND_ID) as AscendAbility;
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.sword')!.values as unknown as SwordTuning;
  const enemy = (id: string, x: number, z: number) => {
    const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [x, 0, z], yawDeg: 180 }, { id, teamId: 'enemy' });
    sim.combat.add(dummy);
    return dummy;
  };
  const tap = (code: string) => { sim.input.press(code); sim.step(); sim.input.release(code); sim.step(); };
  sim.place(0, 0, 0);
  tap('Digit4');
  sim.run(8);
  const hits: number[] = [];
  sim.events.on('combat:hit', (e) => { if (e.ability === SLAM_IMPACT_ID) hits.push(e.damage); });
  return { sim, module, t, enemy, tap, hits };
}

describe('Holy Slam', () => {
  it('hangs, dives and kneels, hitting everyone in reach and none beyond', () => {
    const { sim, t, enemy, tap, hits } = setup();
    const near = enemy('near', 0, -6.9);
    const far = enemy('far', 0, -17);
    sim.place(0, 12, 0);
    sim.step();
    tap('Digit1');
    sim.step();
    expect(sim.motor.snapshot.stateId).toBe(SLAM_STATE);
    const phases = new Set<string>();
    sim.run(2, () => phases.add(sim.motor.snapshot.pose));
    expect([...phases]).toEqual(expect.arrayContaining(['jchrist.swordSlamHang', 'jchrist.swordSlamDive']));
    expect(hits).toHaveLength(1);
    expect(near.percent).toBeGreaterThan(0);
    expect(far.percent).toBe(0);
    expect(t.slamRadius).toBeLessThan(9);
    sim.run(1);
    expect(sim.motor.snapshot.stateId).not.toBe(SLAM_STATE);
    expect(sim.motor.snapshot.grounded).toBe(true);
  });

  it('drives straight down fast, and only once per airtime', () => {
    const { sim, t, tap } = setup();
    sim.place(0, 30, 0);
    sim.step();
    tap('Digit1');
    let fastest = 0;
    sim.run(0.6, () => { fastest = Math.max(fastest, -sim.motor.velocity.y); });
    expect(fastest).toBeGreaterThanOrEqual(t.slamDiveSpeed - 1);
  });

  it('allows only one per airtime', () => {
    const { sim, module, tap } = setup();
    sim.place(0, 30, 0);
    sim.run(0.1);
    (module as unknown as { slammed: boolean }).slammed = true;
    tap('Digit1');
    sim.step();
    expect(sim.motor.snapshot.stateId).not.toBe(SLAM_STATE);
  });

  it('ends Ascend\'s rise and takes over from it', () => {
    const sim = createSim({ def: jchrist, level: testLevel([]) });
    sim.place(0, 0, 0);
    sim.run(1);
    sim.input.press('Digit4');
    sim.step();
    sim.input.release('Digit4');
    sim.run(0.5);
    expect(sim.motor.snapshot.stateId).toBe('jchrist.ascend');
    sim.input.press('Digit1');
    sim.step();
    sim.input.release('Digit1');
    sim.run(0.1);
    expect(sim.motor.snapshot.stateId).toBe(SLAM_STATE);
    sim.run(8);
    expect(sim.motor.snapshot.grounded).toBe(true);
  });

  it('scales with the air charge and orbs', () => {
    const { t } = setup();
    const plain = slamScale(t, 0, false);
    const charged = slamScale(t, 1, false);
    const orbed = slamScale(t, 1, true);
    expect(plain).toEqual({ damage: 1, radius: 1 });
    expect(charged.damage).toBeCloseTo(1 + t.slamChargeBonus);
    expect(orbed.damage).toBeCloseTo((1 + t.slamChargeBonus) * t.slamOrbBonus);
    expect(orbed.radius).toBe(t.slamOrbBonus);
  });

  it('goes forward at an angle, not straight down, and builds its speed', () => {
    const { sim, t, tap } = setup();
    sim.place(0, 20, 0);
    sim.step();
    tap('Digit1');
    const speeds: number[] = [];
    sim.run(1.5, () => { if (sim.motor.snapshot.pose === 'jchrist.swordSlamDive') speeds.push(-sim.motor.velocity.y); });
    expect(speeds[0]!).toBeLessThan(t.slamDiveSpeed * 0.8); // not abrupt
    expect(speeds[speeds.length - 1]!).toBeGreaterThan(speeds[0]!);
    expect(sim.motor.snapshot.position.z).toBeLessThan(-5); // landed in front of where he started
  });

  it('can be cancelled by a jump once the kneel lock is over', () => {
    const { sim, t, tap } = setup();
    sim.place(0, 6, 0);
    sim.step();
    tap('Digit1');
    sim.run(2, () => {});
    sim.place(0, 6, 0);
    sim.step();
    tap('Digit1');
    let kneeling = false;
    for (let i = 0; i < 180 && !kneeling; i++) {
      sim.step();
      kneeling = sim.motor.snapshot.pose === 'jchrist.swordSlamKneel';
    }
    expect(kneeling).toBe(true);
    sim.run(t.slamKneelLock + 0.02);
    expect(sim.motor.snapshot.stateId).toBe(SLAM_STATE); // kneeling, lock over, nothing pressed
    expect(sim.motor.snapshot.stateId).toBe(SLAM_STATE);
    tap('Space');
    sim.step();
    expect(sim.motor.snapshot.stateId).not.toBe(SLAM_STATE);
  });
});
