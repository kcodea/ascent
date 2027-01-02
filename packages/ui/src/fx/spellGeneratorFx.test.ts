import { describe, it, expect } from 'vitest';
import { EQUIPMENT_INDEX } from '@game/content';
import def from './defs/spell-generator-activate.json';

/**
 * SPELL GENERATOR's use FX (owner batch 2026-10-07): the owner's FX Workbench export, registered as
 * `spell-generator-activate` and named by the Equipment's `useFxId`, so the slot plays it on activation (an
 * untargeted Equipment's def plays ON the slot). This pins the wiring.
 */
describe('spell-generator-activate', () => {
  it('is the Spell Generator use def, 600 ms', () => {
    expect(EQUIPMENT_INDEX['spell_generator']!.useFxId).toBe('spell-generator-activate');
    expect(def.id).toBe('spell-generator-activate');
    expect(def.duration).toBe(600);
  });
});
