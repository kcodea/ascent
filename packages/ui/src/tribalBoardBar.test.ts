import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { MENAGERIE, careerStats, tribalBoardTribe, type RunHistoryEntry } from './runHistory';

/**
 * R-STATS-TRIBE-01 (owner 2026-12-10): the balance stats file a final board under a tribe only when that tribe has a
 * majority of the board. A board with no majority tribe is a menagerie. All-types minions count toward a tribe that is
 * really there.
 */
const b = (...ids: string[]) => ids.map((cardId) => ({ cardId }));
const DEMON = 'dm_knocked', DRAGON = 'd2_broodfire', NEUTRAL = 'sandbag', ALL = 'n2_paragon';

describe('the tribal board rule (R-STATS-TRIBE-01)', () => {
  it('the fixtures are what the test says they are', () => {
    expect(CARD_INDEX[DEMON]!.tribe).toBe('demon');
    expect(CARD_INDEX[DRAGON]!.tribe).toBe('dragon');
    expect(CARD_INDEX[NEUTRAL]!.tribe).toBe('neutral');
    expect(CARD_INDEX[ALL]!.universalTribe).toBe(true);
  });
  it('2 Demons on a mixed board is a menagerie, not a Demon board (it was, before)', () => {
    expect(tribalBoardTribe(b(DEMON, DEMON, DRAGON, NEUTRAL, NEUTRAL))).toBe(MENAGERIE);
  });
  it('a majority is more than half: 4 of 7 and 3 of 5 pass, 3 of 7 and 3 of 6 do not', () => {
    expect(tribalBoardTribe(b(DEMON, DEMON, DEMON, DEMON, DRAGON, DRAGON, NEUTRAL))).toBe('demon');
    expect(tribalBoardTribe(b(DEMON, DEMON, DEMON, DRAGON, NEUTRAL))).toBe('demon');
    expect(tribalBoardTribe(b(DEMON, DEMON, DEMON, DRAGON, DRAGON, NEUTRAL, NEUTRAL))).toBe(MENAGERIE);
    expect(tribalBoardTribe(b(DEMON, DEMON, DEMON, NEUTRAL, NEUTRAL, NEUTRAL))).toBe(MENAGERIE);
  });
  it('a 3 and 3 split is a menagerie, whichever side stands left', () => {
    expect(tribalBoardTribe(b(DEMON, DEMON, DEMON, DRAGON, DRAGON, DRAGON))).toBe(MENAGERIE);
    expect(tribalBoardTribe(b(DRAGON, DRAGON, DRAGON, DEMON, DEMON, DEMON))).toBe(MENAGERIE);
  });
  it('an all-types minion counts toward a tribe that is really there', () => {
    expect(tribalBoardTribe(b(DEMON, DEMON, DEMON, ALL, DRAGON, DRAGON, NEUTRAL))).toBe('demon');
    expect(tribalBoardTribe(b(DEMON, ALL, NEUTRAL))).toBe('demon');
  });
  it('only all-types or only neutral minions is a menagerie; an empty board is nothing', () => {
    expect(tribalBoardTribe(b(ALL, ALL, ALL))).toBe(MENAGERIE);
    expect(tribalBoardTribe(b(NEUTRAL, NEUTRAL, NEUTRAL))).toBe(MENAGERIE);
    expect(tribalBoardTribe([])).toBeNull();
  });
  it('unknown card ids are skipped, not counted in the board size', () => {
    expect(tribalBoardTribe(b(DEMON, DEMON, 'no_such_card', 'no_such_card', 'no_such_card'))).toBe('demon');
  });
  it('a menagerie game is never the favourite tribe in the local career stats', () => {
    const e = (dominantTribe: RunHistoryEntry['dominantTribe']) => ({ heroId: 'robin', dominantTribe }) as RunHistoryEntry;
    const s = careerStats([e(MENAGERIE), e(MENAGERIE), e('demon')]);
    expect(JSON.stringify(s)).not.toContain(MENAGERIE);
  });
});
