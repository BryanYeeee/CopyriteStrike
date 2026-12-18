import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createPose } from '../../presentation/pose';
import { ProceduralRig } from '../../presentation/ProceduralRig';
import { JCHRIST_POSES } from './poses';

function posed(id: string, time = 0) {
  const rig = new ProceduralRig([], 0xffffff);
  const pose = createPose();
  JCHRIST_POSES[id]!(pose, { phase: 0, speed: 0, time });
  rig.apply(pose, 1, 1);
  const at = (name: Parameters<ProceduralRig['socket']>[0]) => rig.socket(name, new Vector3());
  const joint = (side: 'L' | 'R') => rig.jointPosition(`upperArm${side}`, new Vector3());
  return { at, joint, rig };
}

it('puts the palms together in front of the sternum, in prayer and in a crouch', () => {
  for (const id of ['idle', 'crouch']) {
    const { at } = posed(id);
    const l = at('handL');
    const r = at('handR');
    console.log(id, l.toArray().map((v) => v.toFixed(2)), r.toArray().map((v) => v.toFixed(2)), at('chest').toArray().map((v) => v.toFixed(2)));
    expect(l.distanceTo(r)).toBeLessThan(0.12);
    expect(Math.abs((l.x + r.x) / 2)).toBeLessThan(0.05);
    expect(l.z).toBeLessThan(at('chest').z - 0.05); // in front of the chest (-z is forward)
  }
});

it('opens the arms in welcome, near horizontal and wider in a sprint', () => {
  const run = posed('jchrist.ride');
  const sprint = posed('jchrist.rideSprint');
  for (const side of ['L', 'R'] as const) {
    const hand = run.at(`hand${side}`);
    const shoulder = run.joint(side);
    console.log(side, hand.toArray().map((v) => v.toFixed(2)), shoulder.toArray().map((v) => v.toFixed(2)));
    expect(Math.abs(hand.x - shoulder.x)).toBeGreaterThan(0.5);
    expect(Math.abs(hand.y - shoulder.y)).toBeLessThan(0.25);
  }
  expect(Math.abs(sprint.at('handR').x)).toBeGreaterThan(Math.abs(run.at('handR').x) - 0.01);
});
