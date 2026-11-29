/** R-TARGET-EQUIP-GOLDEN-01 (player report 2026-11-29): Swap's Gilded restriction never blocks an Equipment aim. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { heroAimRefusesGolden } from './aimTargetRules';

describe('a hero power that cannot target a Gilded minion', () => {
  it('refuses a Gilded minion for its own aim', () => {
    expect(heroAimRefusesGolden(false, true, true)).toBe(true);
    expect(heroAimRefusesGolden(false, true, false)).toBe(false);
    expect(heroAimRefusesGolden(false, false, true)).toBe(false);
  });

  it('never refuses anything while an Equipment is the armed aim (Bloodpot on a Gilded minion with the Swap hero)', () => {
    expect(heroAimRefusesGolden(true, true, true)).toBe(false);
    expect(heroAimRefusesGolden(true, true, false)).toBe(false);
  });

  it('the shared aim in Recruit.tsx reads the rule through this helper, with the armed kind', () => {
    const src = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');
    expect(src).toContain('heroAimRefusesGolden(equipArmed, heroTargetsNoGolden,');
    expect(src).not.toMatch(/if \(heroTargetsNoGolden && run\.board\.find/);
  });
});
