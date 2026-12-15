import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hud } from './Hud';
import { fakeDocument, FakeElement } from './panel/fakeDom';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  vi.stubGlobal('document', fakeDocument);
  const parent = new FakeElement('div');
  const settings = { showHud: true };
  const hud = new Hud(parent as unknown as HTMLElement, settings, () => 'extra');
  const panel = parent.children[0]!;
  const element = panel.children[1]!;
  let writes = 0;
  let text = '';
  Object.defineProperty(element, 'textContent', {
    get: () => text,
    set: (value: string) => {
      writes++;
      text = value;
    },
  });
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) hud.update(1 / 60, { frameDt: 1 / 60, ticks: 1, dropped: 3 });
  };
  return { settings, panel, element, run, writes: () => writes };
}

describe('Hud', () => {
  it('writes ten times a second, not every frame', () => {
    const { element, run, writes } = setup();
    run(60);
    expect(writes()).toBe(10);
    expect(element.textContent).toBe('FPS 60 (16.7 ms) · ticks/frame 1.0 · dropped 3\nextra');
  });

  it('hides and stops writing when switched off', () => {
    const { settings, panel, run, writes } = setup();
    run(6);
    settings.showHud = false;
    run(60);
    expect(panel.hidden).toBe(true);
    expect(writes()).toBe(1);
  });
});
