// The only shared file that names a fighter.
import { fourAvatar } from './4v4t4r/definition';
import { fnj } from './fnj/definition';
import { george } from './george/definition';
import { jchrist } from './jchrist/definition';
import { mman } from './mman/definition';
import { spidass } from './spidass/definition';
import type { FighterDefinition } from './types';

const FIGHTERS: Record<string, FighterDefinition> = { spidass, jchrist, george, '4v4t4r': fourAvatar, mman, fnj };
const DEFAULT = spidass;

export function listFighters(): FighterDefinition[] {
  return Object.values(FIGHTERS);
}

export function findFighter(id: string | null): FighterDefinition {
  const found = id ? FIGHTERS[id] : undefined;
  if (id && !found) console.warn(`Unknown fighter "${id}", using ${DEFAULT.id}`);
  return found ?? DEFAULT;
}
