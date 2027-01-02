import { canCopy } from '../effects/arena';
import type { BoardMinion, CardDef, Keyword } from '../types';

/** Wick's id (Season 1 rune reward, set 6). */
export const WICK_ID = 's6_n_wick';

type Banked = { index: number; keyword: Keyword; critChance?: number; spellId?: string };

/**
 * WICK (owner planner 2026-12-22): "Start of Combat: become an exact copy of the minion to the left of this."
 *
 * The Megamimic rule (`megamimic.ts`): applied to a side's board BEFORE it is instantiated (the opening board, and a
 * reserve's board when it steps in), so the copy is a real body for the whole fight and its own Start of Combat fires. Stats,
 * keywords, Gilded state and per-instance fields are the left minion's; the copy carries NO `sourceUid`, so nothing it
 * does carries back and the run keeps the 1/1. Left to right, so a Wick beside a Wick copies what that one became. With
 * nothing to its left (or the Shard Weaver's Core, R-CORE-NOCOPY-01) it fights as itself. A next-combat keyword banked on the left minion (Last Stand) is copied too.
 * Gilded: the copy has double stats. No RNG. Mutates neither input.
 */
export function wickBoard(board: readonly BoardMinion[], banked: readonly Banked[] | undefined, cards: Readonly<Record<string, CardDef>>): { board: BoardMinion[]; banked: readonly Banked[] | undefined } {
  if (!board.some((m) => m.cardId === WICK_ID)) return { board: board as BoardMinion[], banked };
  const out = [...board];
  let keys = banked;
  for (let i = 1; i < out.length; i++) {
    const wick = out[i]!;
    const left = out[i - 1]!;
    if (wick.cardId !== WICK_ID || left.cardId === WICK_ID || !cards[left.cardId] || !canCopy(left.cardId)) continue;
    const copy = structuredClone(left) as BoardMinion;
    delete copy.sourceUid;
    if (wick.golden) { copy.attack *= 2; copy.health *= 2; }
    out[i] = copy;
    const mine = keys?.filter((g) => g.index === i - 1).map((g) => ({ ...g, index: i }));
    if (mine?.length) keys = [...keys!, ...mine];
  }
  return { board: out, banked: keys };
}
