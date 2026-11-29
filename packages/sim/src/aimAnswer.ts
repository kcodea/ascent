import { reduce } from './reducer';
import type { Action, RunState } from './state';

/**
 * THE ANSWER AN AUTO-PLAYER GIVES A PENDING AIM (an aimed Shout, a targeted Choose One, Common Ground's second pick).
 *
 * Every scripted driver (the lobby seat recorder `autoplayRun`, the perf / replay / curve harnesses, the play-out
 * loops in tests) used to answer with the left-most board body. An aim has its own legality rule (Baby Gastrid takes a
 * friendly DWARF, Appetite Agent a Demon, a spell may take a Shop minion), a refused aim returns the SAME state, and a
 * loop reads that as "stuck": the recording ended, or the loop spun to its step guard (2026-09-23 the seed-4 lobby;
 * 2026-11-29 `autoplayRun(11, 'soren')` at wave 6 on a Baby Gastrid).
 *
 * This asks the reducer, the one authority on legality: the first body it accepts, in a fixed order (board left to
 * right, then the Shop, then the hand), so the left-most board body is still the answer wherever it was legal and no
 * existing recording moves. Nothing accepted: `cancelChoice`, the click-away that sends a held play back to the hand.
 * Deterministic, draws no RNG. `null` when no aim is open.
 */
export function pendingAimAnswer(state: RunState): Action | null {
  if (!state.pendingTarget) return null;
  for (const uid of [...state.board.map((c) => c.uid), ...state.shop.map((o) => o.uid), ...state.hand.map((c) => c.uid)]) {
    const action: Action = { type: 'battlecryTarget', targetUid: uid };
    if (reduce(state, action) !== state) return action;
  }
  return { type: 'cancelChoice' };
}
