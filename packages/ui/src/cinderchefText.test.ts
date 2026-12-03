import { describe, it, expect } from 'vitest';
import { liveCardText, type LiveTextParams } from './instView';

/** CINDERCHEF (planner balance 2026-12-01, the REPEAT form, R-REPEAT-01): "Rally: gain +1/+1. Repeat for each Shop spell
 *  cast this turn." The printed step stays; how many times the next Rally lands, 1 + Shop spells this turn, is folded
 *  into the Repeat sentence as (×N) once a Shop spell has been cast, on every surface that runs `liveCardText` (Shop,
 *  hand, board, Discover, end screen, combat). With none cast the printed text is the whole truth (it gains once). */
const base: LiveTextParams = {
  tier: 1, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};

describe('Cinderchef live text: how many times the next Rally lands', () => {
  it('0 Shop spells prints the card as is; 3 prints (×4); gilded with 3 prints (×4) on its +2/+2', () => {
    expect(liveCardText('d2_cinderchef', { ...base, shopSpellsThisTurn: 0 }).text)
      .toBe('**Rally:** gain **+1/+1**. Repeat for each **Shop spell** cast this turn.');
    expect(liveCardText('d2_cinderchef', { ...base, shopSpellsThisTurn: 3 }).text)
      .toBe('**Rally:** gain **+1/+1**. Repeat for each **Shop spell** cast this turn {{(×4)}}.');
    expect(liveCardText('d2_cinderchef', { ...base, golden: true, shopSpellsThisTurn: 3 }).goldenText)
      .toBe('**Rally:** gain **+2/+2**. Repeat for each **Shop spell** cast this turn {{(×4)}}.');
  });

  it('reads the Shop-spell tally, not the any-spell one (a Clue or Ruby raises only spellsThisTurn)', () => {
    expect(liveCardText('d2_cinderchef', { ...base, spellsThisTurn: 4, shopSpellsThisTurn: 1 }).text).toContain('{{(×2)}}');
  });
});
