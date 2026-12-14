import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bool, defineSection, num } from '../../config/params';
import { registerCommonSections } from '../../config/sections';
import type { StorageLike } from '../../config/storage';
import { TuningStore } from '../../config/TuningStore';
import { fakeDocument, FakeElement, FakeOption } from './fakeDom';
import { TuningPanel } from './TuningPanel';

const ground = defineSection({
  id: 'ground', label: 'General movement', scope: 'fighter', order: 5, collapsed: false,
  params: { runSpeed: num('Run speed', 8, 2, 30, 0.1, 'm/s'), snap: bool('Snap', true) },
});
const RUN = 'spidass.ground.runSpeed';

let data: Map<string, string>;
const storage: StorageLike = {
  getItem: (key) => data.get(key) ?? null,
  setItem: (key, value) => void data.set(key, value),
};

/** A fresh store and panel over the same storage, like a page load. */
function load(forceOpen = false) {
  const store = new TuningStore({ storage });
  const common = registerCommonSections(store, { debugUrl: false });
  const live = store.register(ground, { owner: 'spidass', defaults: { runSpeed: 9 } });
  const parent = new FakeElement('div');
  const onVisibilityChange = vi.fn();
  const panel = new TuningPanel(parent as unknown as HTMLElement, store, {
    fighter: 'spidass', storage, forceOpen, actions: {}, onVisibilityChange,
  });

  const root = parent.children[0]!;
  const one = (test: (n: FakeElement) => boolean) => root.findAll(test)[0]!;
  const row = (param: string) => {
    const element = one((n) => n.dataset.param === param);
    const control = (type: string) => element.findAll((n) => n.type === type)[0]!;
    return {
      element,
      range: control('range'),
      number: control('number'),
      reset: element.findAll((n) => n.textContent === '↺')[0]!,
      modified: () => element.classList.contains('modified'),
    };
  };
  const button = (label: string) => one((n) => n.tagName === 'button' && n.textContent === label);
  const section = (key: string) => one((n) => n.dataset.section === key);
  return { store, common, live, panel, root, row, button, section, one, onVisibilityChange };
}

function type(input: FakeElement, value: string, event = 'change'): void {
  input.value = value;
  input.fire(event);
}

beforeEach(() => {
  data = new Map();
  vi.useFakeTimers();
  vi.stubGlobal('document', fakeDocument);
  vi.stubGlobal('Option', FakeOption);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('TuningPanel', () => {
  it('updates the live value while the slider is dragged', () => {
    const { live, row } = load();
    type(row(RUN).range, '12.5', 'input');
    expect(live.runSpeed).toBe(12.5);
    expect(row(RUN).number.value).toBe('12.5');
  });

  it('clamps typed numbers and restores the field after bad input', () => {
    const { live, row } = load();
    type(row(RUN).number, '999');
    expect(live.runSpeed).toBe(30);
    expect(row(RUN).number.value).toBe('30');
    type(row(RUN).number, '999'); // already at max: the field still shows the clamp
    expect(row(RUN).number.value).toBe('30');
    type(row(RUN).number, '');
    expect(live.runSpeed).toBe(30);
    expect(row(RUN).number.value).toBe('30');
  });

  it('marks modified rows and resets one param', () => {
    const { live, row } = load();
    expect(row(RUN).modified()).toBe(false);
    expect(row(RUN).reset.disabled).toBe(true);
    type(row(RUN).number, '11');
    expect(row(RUN).modified()).toBe(true);
    expect(row(RUN).reset.disabled).toBe(false);
    row(RUN).reset.fire('click');
    expect(live.runSpeed).toBe(9);
    expect(row(RUN).number.value).toBe('9');
    expect(row(RUN).modified()).toBe(false);
  });

  it('counts modified params and resets one section', () => {
    const { live, common, row, section } = load();
    type(row(RUN).number, '11');
    type(row('camera.distance').number, '8');
    const summary = section('spidass.ground').children[0]!;
    const count = summary.children[1]!;
    expect(count.textContent).toBe('1 modified');
    summary.children[2]!.fire('click');
    expect(live.runSpeed).toBe(9);
    expect(count.textContent).toBe('');
    expect(common.camera.distance).toBe(8);
  });

  it('Reset all restores fighter and common params and their rows', () => {
    const { live, common, row, button } = load();
    type(row(RUN).number, '11');
    type(row('camera.distance').number, '8');
    button('Reset all').fire('click');
    expect([live.runSpeed, common.camera.distance]).toEqual([9, 5.5]);
    expect(row('camera.distance').number.value).toBe('5.5');
    expect(row('camera.distance').modified()).toBe(false);
  });

  it('keeps values across a reload', () => {
    const first = load();
    type(first.row(RUN).number, '11');
    first.store.flush();
    const second = load();
    expect(second.live.runSpeed).toBe(11);
    expect(second.row(RUN).number.value).toBe('11');
    expect(second.row(RUN).modified()).toBe(true);
  });

  it('applies a preset and refreshes the rows', () => {
    const { live, row, one } = load();
    type(one((n) => n.attributes['aria-label'] === 'Preset'), 'fast');
    expect(live.runSpeed).toBe(11.7);
    expect(row(RUN).number.value).toBe('11.7');
  });

  it('imports JSON through the dialog', () => {
    const { live, button, one, row } = load();
    button('Import JSON').fire('click');
    const text = one((n) => n.tagName === 'textarea');
    text.value = '{"version":1,"overrides":{"spidass.ground":{"runSpeed":10.5}}}';
    button('Apply').fire('click');
    expect(live.runSpeed).toBe(10.5);
    expect(row(RUN).number.value).toBe('10.5');
    expect(one((n) => n.tagName === 'dialog').open).toBe(false);
  });

  it('hides without touching values and remembers visibility and open sections', () => {
    const first = load(true);
    expect(first.root.hidden).toBe(false);
    type(first.row(RUN).number, '11');
    first.panel.toggle();
    expect(first.root.hidden).toBe(true);
    expect(first.onVisibilityChange).toHaveBeenLastCalledWith(false);
    expect(first.live.runSpeed).toBe(11);

    const details = first.section('camera');
    details.open = false;
    details.fire('toggle');
    first.panel.toggle();
    const second = load();
    expect(second.root.hidden).toBe(false);
    expect(second.section('camera').open).toBe(false);
  });
});
