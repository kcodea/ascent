import { describe, it, expect } from 'vitest';
import { grimKillText, summonBuffText } from './cardText';
import { liveCardText } from './instView';

/**
 * SEASON 1 BEASTS, live text (the CLAUDE.md hard rule: a card prints the CURRENT value of what it does, on both chains).
 * Grim's Echo grant grows with the run's Grim-kill tally; the Kennelmaster fork's grant grows with its Avenge improves.
 */
const TALLY = 's6_grim:killed';
const base = { tier: 6, golden: false, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0, undeadBuyAtk: 0, soulsmanGold: 0 };

describe('Grim (Season 1): the printed Echo grant includes every Grim killed this game', () => {
  it('helper: the current grant and the kill count; nothing extra at zero; Gilded doubled; the shipped Grim untouched', () => {
    expect(grimKillText('s6_grim', false, undefined)).toBeNull();
    expect(grimKillText('s6_grim', false, { [TALLY]: { attack: 6, health: 6 } })).toBe(
      '**Echo:** give all friendly and summoned **Beasts** {{+9/+9}}. Improves for every **Grim** killed this game. {{2 killed so far}}');
    expect(grimKillText('s6_grim', true, { [TALLY]: { attack: 3, health: 3 } })).toContain('{{+12/+12}}');
    expect(grimKillText('grim', false, { [TALLY]: { attack: 3, health: 3 } })).toBeNull();
  });
  it('both chains read the side run cardBuffs', () => {
    expect(liveCardText('s6_grim', { ...base, cardBuffs: { [TALLY]: { attack: 3, health: 3 } } }).text).toContain('{{+6/+6}}');
  });
});

describe('Kennelmaster (Season 1): the printed grant is the improved one', () => {
  it('+2 improving by +2: one improve prints +4, Gilded +8', () => {
    expect(summonBuffText('s6_kennel', 0)).toBeNull();
    expect(summonBuffText('s6_kennel', 1)).toBe('When you summon a **Beast**, give it {{+4 Attack}}. **Avenge (3):** Improve this.');
    expect(summonBuffText('s6_kennel', 1, true)).toContain('{{+8 Attack}}');
  });
});
