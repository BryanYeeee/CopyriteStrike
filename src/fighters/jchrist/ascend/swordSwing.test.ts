import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { TuningStore } from '../../../config/TuningStore';
import { createPose } from '../../../presentation/pose';
import { ProceduralRig } from '../../../presentation/ProceduralRig';
import { JChristProps } from '../JChristProps';
import { CHOP_ID, SWORD_ID } from './HolySword';
import { brace, GUARD, sampleSwing, SwordPose } from './swordSwing';
import { SwordView } from './SwordView';
import { ascendSection } from './tuning';
import { swordSection } from './swordTuning';

function swing(stroke: number, phase: number, from = GUARD, recovery = 0): SwordPose {
  const pose = new SwordPose();
  sampleSwing(pose, from, stroke, phase, recovery);
  return pose;
}

it('carries the blade into follow-ups and can interrupt a partial recovery', () => {
  const low = swing(1, 1);
  expect(low.bearing).toBeGreaterThan(1);
  expect(low.lift).toBeLessThan(0);
  expect(swing(2, 0, low)).toEqual(low);
  const high = swing(2, 1, low);
  expect(high.bearing).toBeLessThan(-1);
  expect(high.lift).toBeGreaterThan(0);
  expect(swing(3, 0, high)).toEqual(high);
  const recovering = swing(1, 1, GUARD, 0.3);
  expect(swing(2, 0, recovering)).toEqual(recovering);
  expect(swing(3, 1, high, 1).lift).toBeCloseTo(GUARD.lift);
});

it('alternates the lifted knee and plants the lead foot by impact', () => {
  for (const stage of [1, 2, 3]) {
    const lead = stage === 2 ? 1 : -1;
    expect(swing(stage, 0.30).knee).toBeCloseTo(lead);
    const contact = swing(stage, 0.5);
    expect(contact.knee).toBe(0);
    expect(contact.stride).toBe(lead);
  }
});

it('leads with the hands, crosses the target at the hit check, and braces for the overhead stop', () => {
  const windup = swing(1, 0.45);
  expect(windup.bearing).toBeLessThan(-0.4);
  expect(windup.x).toBeGreaterThan(0);
  for (const stage of [1, 2, 3]) {
    const impact = swing(stage, 0.5);
    expect(Math.abs(impact.bearing)).toBeLessThan(0.15);
    expect(Math.abs(impact.lift)).toBeLessThan(0.15);
  }
  const raised = swing(3, 0.28);
  const stop = swing(3, 0.65);
  expect(raised.lift).toBeGreaterThan(Math.PI / 2);
  expect(stop.lift).toBeLessThan(0);
  expect(stop.pitch).toBeLessThan(raised.pitch);
  const grounded = createPose();
  const airborne = createPose();
  brace(grounded, stop, true);
  brace(airborne, stop, false);
  expect(grounded.drop).toBeGreaterThan(0.15);
  expect(airborne.drop).toBe(0);
});

it('pivots the hips and carries the hilt from shoulder to shoulder with both palms attached', () => {
  const rig = new ProceduralRig([], 0xffffff);
  rig.root.scale.setScalar(2 / 1.8);
  const props = new JChristProps({
    getSocketFrame(name, pos, quat) {
      rig.socketFrame(name, pos, quat);
      return true;
    },
  });
  const store = new TuningStore();
  const tuning = store.register(ascendSection, { owner: 'jchrist' });
  const sword = new SwordView(props, tuning, store.register(swordSection, { owner: 'jchrist' }));
  sword.onMove({ ability: SWORD_ID, variant: 'ready' });
  for (const stage of [1, 2]) {
    sword.onMove({ ability: CHOP_ID, variant: 'chop' + stage, duration: 0.5 });
    for (let frame = 0; frame < 30; frame++) {
      const pose = createPose();
      sword.pose(pose, 1 / 60, true);
      rig.apply(pose, 0.26, 0.4);
      sword.update(rig, frame / 60);
      props.update(1 / 60, null);
      for (const side of ['L', 'R'] as const) {
        const palm = rig.socket(`hand${side}`, new Vector3());
        const local = props.cross.root.worldToLocal(palm);
        expect(Math.hypot(local.x, local.z)).toBeLessThan(0.001);
        expect(Math.abs(local.y)).toBeCloseTo(0.125);
      }
    }
    const direction = stage === 1 ? 1 : -1;
    expect(props.cross.root.position.x * direction).toBeGreaterThan(0.38);
    expect(rig.jointPosition('thighR', new Vector3()).z * direction).toBeGreaterThan(0.05);
  }
  sword.dispose();
  props.dispose();
  rig.dispose();
});
