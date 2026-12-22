import { expect, it } from 'vitest';
import { ZoomReadout, type ZoomView } from './hud';

const idle: ZoomView = {
  zooming: false, flanking: false, carrying: false, grilling: false, lasering: false,
  accelTime: 0, accelIn: null, charge: 1,
};

it('names LMB, RMB and 1 for what they will do', () => {
  const readout = new ZoomReadout();
  const names = (view: Partial<ZoomView>) =>
    (['primary', 'secondary', 'd1'] as const).map((slot) => readout.label(slot, { ...idle, ...view }));
  expect(names({})).toEqual([null, null, null]);
  expect(names({ zooming: true, accelIn: 2.05 })).toEqual(['Fly-by', 'Accel in 2.1 s', null]);
  expect(names({ zooming: true, accelTime: 3.21, charge: 2.45 })).toEqual(['Big ×2.4', 'Accel 3.2 s', null]);
  expect(names({ flanking: true })).toEqual(['Smash', null, null]);
  expect(names({ zooming: true, carrying: true })).toEqual(['Launch', 'Throw', 'Heat']);
  expect(names({ zooming: true, carrying: true, grilling: true })).toEqual(['—', '—', 'Heat']);
  expect(names({ zooming: true, lasering: true })[0]).toBe('—');
});

it('tags the state and locks Shift and Ctrl in a zoom', () => {
  const readout = new ZoomReadout();
  expect(readout.tag(idle)).toBeNull();
  expect(readout.tag({ ...idle, accelTime: 1 })).toBe('ACCEL');
  expect(readout.tag({ ...idle, flanking: true })).toBe('PRIMED');
  expect(readout.tag({ ...idle, carrying: true, accelTime: 1 })).toBe('CARRYING');
  expect(readout.hint('slide', { ...idle, zooming: true })).toBe('Locked');
  expect(readout.hint('jump', { ...idle, zooming: true })).toBeNull();
  expect(readout.hint('sprintDodge', idle)).toBeNull();
});
