import { describe, it, expect } from 'vitest';
import { liveCardText, type LiveTextParams } from './instView';

// Flo Rida, owner 2026-10-08: "flo rida should add the word permanently to its text so it does not reset per round".
// The live text keeps printing the CURRENT grant (base + 3/+4 per Beast this copy has seen since 2026-11-29, x golden) through the one
// chain the shop, board, hand and combat (`Unit.tsx`) all read, and keeps the new word. R-FLORIDA-01.
const base: LiveTextParams = {
  tier: 1, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};

describe('Flo Rida live text: the current grant, permanently improving', () => {
  it('prints the live grant and the word permanently, plain and gilded', () => {
    expect(liveCardText('b2_florida', { ...base, summonBonus: 0 }).text)
      .toBe('When you summon a **Beast**, give it {{+3/+4}} and permanently improve this.');
    expect(liveCardText('b2_florida', { ...base, summonBonus: 2 }).text)
      .toBe('When you summon a **Beast**, give it {{+9/+12}} and permanently improve this.');
    expect(liveCardText('b2_florida', { ...base, summonBonus: 2, golden: true }).goldenText)
      .toBe('When you summon a **Beast**, give it {{+18/+24}} and permanently improve this.');
  });

  it('after an in-place gild (count halved, owner 2026-10-08 "yes fix") it prints the earned value, not double', () => {
    // A plain Flo that saw 3 Beasts grants +12/+16. Gilded in place: the count halves to 1.5, so the golden read is
    // (3 + 4.5) x 2 = +15 Attack, (4 + 6) x 2 = +20 Health (base doubled, the earned +9/+12 at face value). Beardsley (base +2/+1, improving +2/+1 since 2026-11-18):
    // (2 + 2 x 1.5) x 2 Attack, (1 + 1.5) x 2 Health = +10/+5, what the engine's `onSummonTribeBuffFlat` grants.
    expect(liveCardText('b2_florida', { ...base, summonBonus: 1.5, golden: true }).goldenText).toContain('{{+15/+20}}');
    expect(liveCardText('b2_beardsley', { ...base, summonBonus: 1.5, golden: true }).goldenText).toContain('{{+10/+5}}');
  });
});
