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
import { CAST_TALLY_COUNTER, MINION_QUEST_COUNTER, type BoardCard } from '@game/sim';

const EMPTY: ReadonlyMap<string, number> = new Map();

/** The Quest counts delivered so far, by board uid. */
export const questTallyDeltasOf = (counters: ReadonlyMap<string, number>): ReadonlyMap<string, number> => deltasOf(counters, MINION_QUEST_COUNTER);
/** The spells a "when you cast N spells" minion counted so far, by board uid (R-CAST-TALLY-EOT-01). */
export const castTallyDeltasOf = (counters: ReadonlyMap<string, number>): ReadonlyMap<string, number> => deltasOf(counters, CAST_TALLY_COUNTER);
function deltasOf(counters: ReadonlyMap<string, number>, prefix: string): ReadonlyMap<string, number> {
  let out: Map<string, number> | null = null;
  for (const [k, v] of counters) {
    if (!k.startsWith(prefix) || v === 0) continue;
    (out ??= new Map()).set(k.slice(prefix.length), v);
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

/** `card` with the spells counted so far on its cast meter (Cavern Fiend's three nodes). */
export function withCastTally(card: BoardCard, deltas: ReadonlyMap<string, number>): BoardCard {
  const d = deltas.get(card.uid);
  return d ? { ...card, rubyCastTick: (card.rubyCastTick ?? 0) + d } : card;
}
