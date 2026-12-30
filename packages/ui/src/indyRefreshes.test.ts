/** PETE × ANCIENT OF GENESIS (R-ANCPETE-08): an Indy's printed number and its counter read 4, and 5 for everyone else. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { runeRewrittenText, stepProgress } from './cardText';

const INDY = CARD_INDEX['n3_indy']!;

describe('Indy, live number of Refreshes', () => {
  it('prints 4 (marked as changed) with the pairing, plain and Gilded, and 5 without', () => {
    expect(runeRewrittenText(INDY.id, INDY.text!, { indyEvery: 4 })).toContain('{{4 times}}');
    expect(runeRewrittenText(INDY.id, INDY.goldenText!, { indyEvery: 4 }, true)).toContain('{{4 times}}');
    expect(runeRewrittenText(INDY.id, INDY.text!, { indyEvery: 5 })).toBe(INDY.text);
  });
  it('the counter runs to the same number', () => {
    expect(stepProgress(INDY.id, { eotTick: 3, indyEvery: 4 })).toEqual({ current: 3, total: 4 });
    expect(stepProgress(INDY.id, { eotTick: 3 })).toEqual({ current: 3, total: 5 });
  });
});
