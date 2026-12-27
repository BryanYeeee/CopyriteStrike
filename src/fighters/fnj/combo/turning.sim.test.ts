import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../../core/constants';
import { angleDelta } from '../../../core/math';
import { createSim } from '../../../movement/testHarness';
import { fnj } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

for (const j of [false, true]) {
  for (const running of [false, true]) {
    it(`turns smoothly while LMB is held (${j ? 'J' : 'F'} leading, ${running ? 'running' : 'standing'})`, () => {
      const sim = createSim({ def: fnj });
      sim.place(0, 0, 0);
      const view = fnj.createPresenter({ def: fnj, store: sim.store, events: sim.events, tuning: sim.motor.baseTuning });
      const bodies = ['F', 'J'].map((name) => view.root.getObjectByName(name)!);
      const draw = () => view.update(sim.motor.interpolate(1), SIM_DT);
      if (j) { sim.hold('ability.d1'); sim.run(0.3, draw); sim.releaseAll(); }
      if (running) sim.hold('move.forward');
      sim.hold('ability.primary');
      sim.run(0.5, draw);
      const rate = 4; // rad/s
      const yaws = bodies.map((b) => b.rotation.y);
      const offset = sim.motor.snapshot.attachPoint!.clone().sub(sim.fighter.position);
      const last = offset.clone();
      let facing = sim.fighter.facingYaw;
      sim.run(3, () => {
        draw();
        expect(Math.abs(angleDelta(facing, sim.fighter.facingYaw))).toBeLessThan(rate * SIM_DT * 1.5);
        facing = sim.fighter.facingYaw;
        expect(Math.abs(angleDelta(facing, sim.look.yaw))).toBeLessThan(0.05);
        offset.copy(sim.motor.snapshot.attachPoint!).sub(sim.fighter.position);
        expect(offset.distanceTo(last)).toBeLessThan(0.2);
        last.copy(offset);
        bodies.forEach((b, i) => {
          expect(Math.abs(angleDelta(yaws[i]!, b.rotation.y))).toBeLessThan(0.2);
          yaws[i] = b.rotation.y;
        });
        sim.look.yaw += rate * SIM_DT;
      });
      view.dispose();
    });
  }
}
