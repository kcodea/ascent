import { describe, it, expect } from 'vitest';
import { createRun, reduce, type BoardCard, type RunState } from './index';

/**
 * THE UNIVERSAL TRIPLE-ACCRUAL RULE (owner, restated 2026-08-02: "the buff is not supposed to reset when
 * tripled" — ever).
 *
 * The 2026-07-31 fix was an opt-in registry, and every accruing effect added after it silently inherited the
 * reset bug. The audit found FOUR leakers, each pinned here: Menagerie Mammoth (the owner's report), King
 * Oona, Broodwright, and Trophy Stalker. The merge now preserves ANY nonzero `summonBonus` through gilding
 * with no registry to forget — a fifth accruing card added next month is covered the day it ships. Since 2026-12-01
 * (R-GILD-SUM-02, Battlegrounds logic) EVERY copy's growth combines (was the top two): a card that reads
 * `(base + accrual) x golden` stores half the sum (`gildedAccrualMerge`), so the x2 read pays each copy's growth once.
 */
const gild = (cardId: string, tribe: BoardCard['tribe'], bonuses: [number, number, number]): number | undefined => {
  const copy = (uid: string, bonus: number): BoardCard =>
    ({ uid, cardId, tribe, attack: 1, health: 1, keywords: [], golden: false, ...(bonus > 0 ? { summonBonus: bonus } : {}) });
  let s: RunState = {
    ...createRun(1), phase: 'recruit', embers: 0, shop: [],
    board: [copy('a', bonuses[0]), copy('b', bonuses[1])],
    hand: [copy('c', bonuses[2])],
  };
  s = reduce(s, { type: 'play', uid: 'c' }); // third copy → triple
  return [...s.board, ...s.hand].find((c) => c.cardId === cardId && c.golden)?.summonBonus;
};

describe('gilding never resets an accrued improvement — the four audit leakers', () => {
  it('Menagerie Mammoth keeps its per-summon escalation (the owner report)', () => {
    // (Wooly no longer reads the accrual since its rework; the carry itself still must not reset.)
    expect(gild('b2_mammoth', 'beast', [3, 2, 0]), 'every copy procs combine, halved for the x2 read').toBe(2.5);
  });
  it("King Oona keeps her Avenge improvement", () => {
    expect(gild('b2_oona', 'beast', [2, 1, 0])).toBe(1.5); // (2 + 1 + 0) / 2: Oona reads (base + accrual) x golden
  });
  it('Broodwright keeps its Avenge improvement', () => {
    // (2 + sb) x golden: copies +6, +3 and +2 -> Gilded +4 + 4 + 1 + 0 = +9 (R-GILD-SUM-02).
    expect(gild('dm_broodwright', 'demon', [4, 1, 0])).toBe(2.5);
  });
  it('Trophy Stalker keeps its per-attack Rally growth', () => {
    // (5 + sb) x golden: copies +15, +10 and +5 -> Gilded +10 + 10 + 5 + 0 = +25 (R-GILD-SUM-02).
    expect(gild('trophystalker', 'beast', [10, 5, 0])).toBe(7.5);
  });
  it('a card with NO accrual still gilds with summonBonus unset', () => {
    expect(gild('drummer', 'neutral', [0, 0, 0])).toBeUndefined();
  });
});
