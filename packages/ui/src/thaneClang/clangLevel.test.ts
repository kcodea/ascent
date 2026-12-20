import { describe, expect, it } from 'vitest';
import { THANE_CLANG_MIX, THANE_HIT } from '../sfx';

/* R-THANE-CLANG-01: his sound sits with the game's other special effects (owner 2026-12-19, "bring down volume to be in line").
   These gains were measured at -26.3 dB leaving the game; the first ones played at -18.2. */
describe("Thane's clang is no louder than the game's other special effects", () => {
  it('keeps the measured gains', () => {
    expect(THANE_CLANG_MIX.map((c) => [c[1], c[2]])).toEqual([
      ['equipmentsheen', 0.84], ['fx/metal-woosh', 0.326], ['fx/lode-clang', 0.25], ['fx/rune-buff-trail-cast', 0.163],
    ]);
    expect(THANE_HIT.gain).toBe(0.216);
  });
});
