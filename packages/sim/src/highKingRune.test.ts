/**
 * RUNE OF THE HIGH KING (owner 2026-11-29): "make the high king rune give a brill and brills only require 8 gold to trigger".
 * The threshold is the one rule `goldSpentEvery`, which `applyGoldSpent` pays on and both text chains print.
 */
import { describe, expect, it } from 'vitest';
import { RUNE_INDEX } from '@game/content';
import { applyGoldSpent, BRILL_ID, goldSpentEvery, HIGH_KING_EVERY } from './recruit';
import { createRun } from './state';
import type { BoardCard, RunState } from './state';

const brill = (uid: string, goldTick = 0): BoardCard => ({ uid, cardId: BRILL_ID, attack: 5, health: 8, golden: false, goldTick } as unknown as BoardCard);
const runWith = (highKing: boolean, board: BoardCard[]): RunState => {
  const s = createRun(7);
  s.board = board; s.hand = []; s.tier = 6;
  s.questFlags = { ...(s.questFlags ?? {}), ...(highKing ? { runeHighKing: true } : {}) };
  return s;
};

describe('Rune of the High King', () => {
  it('grants a Brill and carries the flag; its text says 8 Gold', () => {
    const r = RUNE_INDEX['rune_high_king']!;
    expect(r.text).toBe('Get a **Dwarf King, Brill**. Your **Brills** only need **8 Gold** spent to trigger.');
    expect(r.reward).toEqual({ kind: 'multi', rewards: [{ kind: 'grant', cards: ['dw_brill'] }, { kind: 'combatFlag', flag: 'runeHighKing' }] });
  });

  it('the one threshold rule: 8 for a Brill with the rune, the printed 10 without, and no other card moves', () => {
    expect(HIGH_KING_EVERY).toBe(8);
    expect(goldSpentEvery(BRILL_ID, 10, false, true)).toBe(8);
    expect(goldSpentEvery(BRILL_ID, 10, false, false)).toBe(10);
    expect(goldSpentEvery('dw_tapkeeper', 10, false, true)).toBe(10);
    expect(goldSpentEvery('dw_mountainbond', 8, false, true)).toBe(8); // Deep Bond's card is untouched by this rune
  });

  it('a Brill pays after 8 Gold spent with the rune, and not before 10 without it', () => {
    const on = runWith(true, [brill('a')]);
    applyGoldSpent(on, 7);
    expect(on.hand).toHaveLength(0);
    applyGoldSpent(on, 1);
    expect(on.hand).toHaveLength(1);
    expect(on.board[0]!.goldTick).toBe(0);

    const off = runWith(false, [brill('b')]);
    applyGoldSpent(off, 8);
    expect(off.hand).toHaveLength(0);
    applyGoldSpent(off, 2);
    expect(off.hand).toHaveLength(1);
  });

  it('every Brill the run owns uses the 8, Gilded too', () => {
    const s = runWith(true, [brill('a'), { ...brill('g'), golden: true } as BoardCard]);
    applyGoldSpent(s, 8);
    expect(s.hand).toHaveLength(3); // one from the plain Brill, two from the Gilded one
  });
});
