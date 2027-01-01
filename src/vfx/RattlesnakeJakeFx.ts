// What a fight with Rattlesnake Jake throws about: sand off his belly, brass off his belts, fire
// from his gun, and blood (docs/rattlesnake-jake.md §6). Drawn by `Gore`'s pools. Render only.
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { Gore } from './Gore';

const SAND = 0xd9b67d, EMBER = 0xff7a1c, FLASH = 0xffc64a, BRASS = 0xc98f35, LEATHER = 0x3a2216, IRON = 0x55565c;
const SMOKE = 0x3b3431, BLOOD = 0xc3102c, BRIGHT = 0xff3247, SCALE = 0x8a6c40, VENOM = 0x8dff1e;

interface Hooks {
  /** Shakes the view (m). */
  shake(size: number): void;
  /** Holds the action for a moment (s). */
  freeze(seconds: number): void;
  /** Something bounced off the shield. */
  block(x: number, y: number, z: number): void;
  /** How far the player is from there (m). */
  distance(x: number, z: number): number;
}

export function rattlesnakeJakeFx(gore: Gore, events: EventBus<GameEvents>, hooks: Hooks): void {
  /** Weaker the further off it is. */
  const shake = (size: number, x: number, z: number): void => hooks.shake(size / (1 + hooks.distance(x, z) / 60));

  events.on('combat:hit', ({ target, x, y, z, ko }) => {
    if (target === 'jake-head') {
      gore.star(x, y, z, 2.6);
      gore.spray(x, y, z, 0, 3, 0, 24, 9, BLOOD, 0.34, 1.3, true);
    } else if (target.startsWith('jake-belt')) {
      gore.star(x, y, z, ko ? 5 : 1.8);
      gore.spray(x, y, z, 0, 2, 0, 9, 11, FLASH, 0.15, 0.45, false);
      gore.spray(x, y, z, 0, 3, 0, 5, 8, BRASS, 0.24, 0.8, false);
    } else if (target === 'jake-gun') {
      gore.star(x, y, z, 2.2);
      gore.spray(x, y, z, 0, 2, 0, 14, 14, FLASH, 0.14, 0.5, false);
      gore.spray(x, y, z, 0, 2, 0, 5, 8, IRON, 0.26, 0.8, false);
    }
  });

  events.on('jake:moment', ({ kind, x, y, z, index }) => {
    switch (kind) {
      case 'erupt':
        gore.spray(x, 0.5, z, 0, 22, 0, 150, 16, SAND, 0.95, 1.9, false);
        gore.ring(x, 0.4, z, 44, SAND);
        shake(0.3, x, z);
        break;
      case 'warn':
        gore.ring(x, y, z, 26, EMBER);
        shake(0.12, x, z);
        break;
      case 'rush':
        gore.spray(x, 0.3, z, 0, 8, 0, 60, 14, SAND, 0.6, 1, false);
        gore.ring(x, 0.4, z, 26, SAND);
        shake(0.16, x, z);
        break;
      case 'bite':
        gore.star(x, y, z, 5);
        gore.spray(x, y, z, 0, 4, 0, 26, 9, BRIGHT, 0.14, 0.8, true);
        hooks.freeze(0.09);
        break;
      case 'crash':
        gore.spray(x, y, z, 0, 6, 0, 70, 15, 0xcabda6, 0.7, 1.4, false);
        gore.ring(x, y, z, 24, 0xffe9c8);
        shake(0.28, x, z);
        break;
      case 'block':
        gore.star(x, y, z, 1.4);
        gore.spray(x, y, z, 0, 1, 0, 6, 8, EMBER, 0.12, 0.35, false);
        hooks.block(x, y, z);
        break;
      case 'clang':
        gore.star(x, y, z, 1.4);
        gore.spray(x, y, z, 0, 2, 0, 10, 13, FLASH, 0.12, 0.4, false);
        break;
      case 'belt':
        // The whole belt cooks off.
        gore.star(x, y, z, 11);
        gore.ring(x, y, z, 30, EMBER);
        gore.spray(x, y, z, 0, 12, 0, 80, 20, BRASS, 0.55, 1.9, false);
        gore.spray(x, y, z, 0, 8, 0, 26, 13, LEATHER, 0.85, 1.7, false);
        gore.spray(x, y, z, 0, 6, 0, 70, 26, FLASH, 0.34, 0.9, false);
        hooks.freeze(0.1);
        shake(0.2, x, z);
        break;
      case 'aura':
        gore.star(x, y, z, 16);
        for (const size of [34, 56]) gore.ring(x, y, z, size, EMBER);
        gore.spray(x, y, z, 0, 5, 0, 130, 34, EMBER, 0.55, 1.4, false);
        hooks.freeze(0.16);
        shake(0.3, x, z);
        break;
      case 'wake':
        // He comes round, and it starts.
        gore.star(x, y, z, 12);
        for (const size of [22, 44]) gore.ring(x, y, z, size, VENOM);
        gore.spray(x, y, z, 0, 9, 0, 50, 14, VENOM, 0.4, 1.2, false);
        shake(0.2, x, z);
        break;
      case 'surge':
        gore.ring(x, y, z, 6 + index * 2.4, VENOM);
        gore.spray(x, y + index * 0.8, z, 0, 10, 0, 7, 7, VENOM, 0.36, 0.9, false);
        gore.spray(x, 0.4, z, 0, 5, 0, 5, 9, SAND, 0.6, 0.9, false);
        break;
      case 'armed':
        // The gun tears itself open into a rocket launcher.
        gore.star(x, y, z, 20);
        for (const size of [22, 42, 70]) gore.ring(x, y, z, size, VENOM);
        gore.spray(x, y, z, 0, 5, 0, 110, 30, VENOM, 0.5, 1.5, false);
        gore.spray(x, y, z, 0, 8, 0, 34, 18, IRON, 0.6, 1.7, false);
        hooks.freeze(0.12);
        shake(0.28, x, z);
        break;
      case 'rage':
        gore.star(x, y, z, 18);
        for (const size of [30, 60, 95]) gore.ring(x, y, z, size, VENOM);
        gore.ring(x, 0.5, z, 120, SAND);
        gore.spray(x, 0.5, z, 0, 9, 0, 90, 30, SAND, 0.8, 1.4, false);
        gore.spray(x, y, z, 0, 4, 0, 60, 26, EMBER, 0.45, 1.1, false);
        hooks.freeze(0.1);
        shake(0.34, x, z);
        break;
      case 'aim':
        gore.ring(x, y, z, 9, index ? VENOM : EMBER);
        break;
      case 'fire':
        gore.star(x, y, z, 8);
        gore.ring(x, y, z, 14, index ? VENOM : FLASH);
        gore.spray(x, y, z, 0, 2, 0, 30, 20, index ? VENOM : FLASH, 0.4, 0.5, false);
        gore.spray(x, y, z, 0, 4, 0, 18, 7, SMOKE, 0.9, 1.4, false);
        shake(0.1, x, z);
        break;
      case 'blast':
        gore.star(x, y, z, 9);
        gore.ring(x, Math.max(0.4, y), z, 20, index ? VENOM : EMBER);
        gore.spray(x, y, z, 0, 11, 0, 46, 17, SAND, 0.65, 1.3, false);
        gore.spray(x, y, z, 0, 7, 0, 40, 21, index ? VENOM : EMBER, 0.42, 0.7, false);
        gore.spray(x, y, z, 0, 7, 0, 16, 8, SMOKE, 1, 1.6, false);
        shake(0.2, x, z);
        break;
      case 'loose':
        // It has stopped steering: now is the time to step aside.
        gore.star(x, y, z, 4);
        gore.ring(x, y, z, 13, 0xff2a10);
        break;
      case 'gun':
        gore.star(x, y, z, 13);
        gore.ring(x, y, z, 34, FLASH);
        gore.spray(x, y, z, 0, 10, 0, 80, 22, IRON, 0.7, 1.9, false);
        gore.spray(x, y, z, 0, 6, 0, 80, 26, EMBER, 0.45, 1.1, false);
        gore.spray(x, y, z, 0, 8, 0, 34, 9, SMOKE, 1.2, 2, false);
        hooks.freeze(0.14);
        shake(0.26, x, z);
        break;
      case 'death':
        gore.star(x, y, z, 14);
        gore.spray(x, y, z, 0, 9, 0, 90, 20, BLOOD, 0.7, 1.9, true);
        hooks.freeze(0.22);
        shake(0.3, x, z);
        break;
      case 'burst':
        gore.spray(x, y, z, 0, 9, 0, 9, 5 + index * 1.4, BLOOD, 0.12 + index * 0.08, 1.4, true);
        gore.spray(x, y, z, 0, 9, 0, 6, 4 + index * 1.4, SCALE, 0.14 + index * 0.1, 1.5, false);
        break;
      case 'gone':
        gore.star(x, y, z, 18);
        gore.ring(x, 0.6, z, 60, 0xffd9c0);
        gore.spray(x, y, z, 0, 12, 0, 160, 26, BRIGHT, 0.8, 2, true);
        hooks.freeze(0.12);
        shake(0.34, x, z);
        break;
      case 'sand':
        gore.spray(x, y, z, 0, 2.5, 0, 2 + index * 0.16, 4 + index * 0.12, SAND, 0.45, 0.8, false);
    }
  });
}
