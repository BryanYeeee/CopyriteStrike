// The only shared file that names a fighter.
import { spidass } from './spidass/definition';
import type { FighterDefinition } from './types';

const FIGHTERS: Record<string, FighterDefinition> = { spidass };
const DEFAULT = spidass;

export function findFighter(id: string | null): FighterDefinition {
  const found = id ? FIGHTERS[id] : undefined;
  if (id && !found) console.warn(`Unknown fighter "${id}", using ${DEFAULT.id}`);
  return found ?? DEFAULT;
}
