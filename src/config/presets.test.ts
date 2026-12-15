import { describe, expect, it } from 'vitest';
import { airSection, groundSection, rollSection, slideSection } from '../movement/tuning';
import { webSwingSection } from '../fighters/spidass/webSwing/tuning';
import { PRESETS } from './presets';

const SECTIONS = [groundSection, airSection, slideSection, rollSection, webSwingSection];

describe('presets', () => {
  it('only multiply params that exist', () => {
    for (const preset of PRESETS) {
      for (const [id, params] of Object.entries(preset.multipliers)) {
        const section = SECTIONS.find((s) => s.id === id);
        expect(section, `${preset.id}: ${id}`).toBeDefined();
        for (const name of Object.keys(params)) {
          expect(Object.keys(section!.params), `${preset.id}: ${id}.${name}`).toContain(name);
        }
      }
    }
  });
});
