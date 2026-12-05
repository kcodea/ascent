/**
 * A QUEST TALLY MOVES ON ITS END OF TURN BEAT (owner 2026-12-03: "I'm pretty sure some of our cascades evolve minions
 * also aren't tracking data in real time and we definitely need them to. That is our standard is real time updating.",
 * R-MINIONQUEST-TALLY-02).
 *
 * The End of Turn presentation renders the board as it was BEFORE End of Turn and layers each delivered consequence on
 * at its beat. The engine logs every Quest count as a `counterChanged` named `minionQuest:<uid>` (sim `minionQuest.ts`,
 * `MINION_QUEST_COUNTER`), so the tally a beat moved is the pre-End-of-Turn counter plus the counts delivered so far.
 * Pure: the projection in, the per-uid count delivered so far out.
 */
import { MINION_QUEST_COUNTER, type BoardCard } from '@game/sim';

const EMPTY: ReadonlyMap<string, number> = new Map();

/** The Quest counts delivered so far, by board uid. */
export function questTallyDeltasOf(counters: ReadonlyMap<string, number>): ReadonlyMap<string, number> {
  let out: Map<string, number> | null = null;
  for (const [k, v] of counters) {
    if (!k.startsWith(MINION_QUEST_COUNTER) || v === 0) continue;
    (out ??= new Map()).set(k.slice(MINION_QUEST_COUNTER.length), v);
  }
  return out ?? EMPTY;
}

/** `card` as the End of Turn beat shows it: its own pre-End-of-Turn counter plus the counts delivered so far. A copy
 *  that does not own its Quest, or one already paid, is returned untouched. */
export function withQuestTally(card: BoardCard, deltas: ReadonlyMap<string, number>): BoardCard {
  const d = deltas.get(card.uid);
  if (!d || card.minionQuestOwner !== card.uid || card.minionQuestDone) return card;
  return { ...card, minionQuestProgress: (card.minionQuestProgress ?? 0) + d };
}
