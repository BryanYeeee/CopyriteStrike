import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AbilityStatus } from '../fighters/types';
import { AbilityTray } from './AbilityTray';

let writes = 0;

/** Just enough of an element to count what is written to it. */
function element(): unknown {
  const classes = new Set<string>();
  const count = (): void => { writes++; };
  const own: Record<string, unknown> = {
    classes,
    classList: {
      add: (c: string) => { count(); classes.add(c); },
      remove: (c: string) => { count(); classes.delete(c); },
      toggle: (c: string, on: boolean) => { count(); if (on) classes.add(c); else classes.delete(c); },
    },
    style: new Proxy({ setProperty: count, removeProperty: count } as Record<string, unknown>, {
      set: (target, key, value) => { count(); target[key as string] = value; return true; },
    }),
    children: [] as unknown[],
    append(...nodes: unknown[]) { count(); (own.children as unknown[]).push(...nodes); for (const n of nodes) (n as { parentNode: unknown }).parentNode = proxy; },
    setAttribute: count, remove: count, animate: () => { count(); return {}; }, cloneNode: element,
  };
  const proxy: unknown = new Proxy(own, { set: (target, key, value) => { count(); target[key as string] = value; return true; } });
  return proxy;
}

beforeEach(() => vi.stubGlobal('document', { createElement: element, createElementNS: element }));
afterEach(() => vi.unstubAllGlobals());

it('writes only what changed, and flashes a tile while it is urgent', () => {
  const status: AbilityStatus = { label: 'Grass sword', active: false, cooldown: 0, icon: '<path/>', tint: '#0f0', sub: '<path/>', timer: 3 };
  const tray = new AbilityTray([{ key: '2', icon: null, status: () => status }], null);
  const tile = (tray.element.children as unknown as { classes: Set<string> }[])[0]!;
  tray.update();
  status.timer = 0;
  tray.update();
  writes = 0;
  for (let i = 0; i < 10; i++) tray.update();
  expect(writes).toBe(0);
  status.urgent = true;
  tray.update();
  expect(tile.classes.has('gh-urgent')).toBe(true);
  expect(writes).toBe(1);
  tray.update();
  expect(writes).toBe(1);
  status.urgent = false;
  tray.update();
  expect(tile.classes.has('gh-urgent')).toBe(false);
});
