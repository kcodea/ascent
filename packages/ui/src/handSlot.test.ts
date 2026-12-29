import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openSlotX } from './handSlot';

describe('R-FX-SPELL-LOOKS-01: a Lasso cast from hand is thrown from the next open hand slot', () => {
  it('the slot is one step past the last card, and further for each card already on its way', () => {
    expect(openSlotX([0, 90, 180], 100, 0, 0)).toBe(320);
    expect(openSlotX([0, 90, 180], 100, 0, 2)).toBe(500);
    expect(openSlotX([40], 100, 0, 0)).toBeCloseTo(179);
    expect(openSlotX([], 100, 500, 0)).toBe(500);
  });
  it('the spell uses it, and never the place where the card was let go', () => {
    const recruit = readFileSync(new URL('./Recruit.tsx', import.meta.url), 'utf8');
    expect(recruit).toContain('from = nextHandSlot(runRef.current.hand, ev.handUid);');
    expect(recruit).not.toContain('lassoDropRef');
  });
});
