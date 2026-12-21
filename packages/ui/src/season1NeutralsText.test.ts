import { describe, it, expect } from 'vitest';
import { liveCardText, type LiveTextParams } from './instView';
import { isEpicUnit } from './epicMedallion';

/**
 * SEASON 1 NEUTRALS, live text (owner planner 2026-12-21): the forked Paragon prints its CURRENT Rally grant (base + this
 * copy's improvements), the forked Fatecarver its grant with the Shop-spell power folded in. Both ride the shared helpers
 * (`summonBuffText`, `spellPowerEchoText`) on the one chain the Shop, board, hand and combat card read.
 */
const base: LiveTextParams = {
  tier: 6, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};

describe('Season 1 Fatecarver: +4/+4, improved by Spell Power', () => {
  it('prints the printed text at no spell power', () => {
    expect(liveCardText('s6_n2_fatecarver', base).text).toBe('When you cast a **Shop spell**, give a friendly minion of each type **+4/+4**. Improves with **Spell Power**.');
  });
  it('folds the spell power in, per stat; Gilded doubles the total', () => {
    expect(liveCardText('s6_n2_fatecarver', { ...base, spellBonus: 2, spellBonusH: 3 }).text).toContain('{{+6/+7}}');
    expect(liveCardText('s6_n2_fatecarver', { ...base, golden: true, spellBonus: 2, spellBonusH: 3 }).goldenText).toContain('{{+12/+14}}');
  });
});

describe('Season 1 Paragon: the current Rally grant', () => {
  it('two improvements (+2/+2 each) print +6/+6; Gilded +12/+12', () => {
    expect(liveCardText('s6_n2_paragon', { ...base, summonBonus: 4 }).text).toContain('{{+6/+6}}');
    expect(liveCardText('s6_n2_paragon', { ...base, golden: true, summonBonus: 4 }).goldenText).toContain('{{+12/+12}}');
  });
});

describe('Season 1 Uron wears the epic medallion like its base', () => {
  it('fork and base', () => {
    expect(isEpicUnit('uron')).toBe(true);
    expect(isEpicUnit('s6_uron')).toBe(true);
  });
});

describe('the shipped Fatecarver stays flat', () => {
  it('no spell power fold without the param', () => {
    expect(liveCardText('n2_fatecarver', { ...base, spellBonus: 5, spellBonusH: 5 }).text).toBe(liveCardText('n2_fatecarver', base).text);
  });
});
