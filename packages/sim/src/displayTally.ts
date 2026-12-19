/**
 * THE RUN'S DISPLAY TALLY (owner 2026-12-04, R-SPECTATE-GAMESOFAR-01: the spectate bar's "game so far": "can we add stats
 * for the game so far like apm w/l fights, gold spent etc"). Lifetime counters the run never kept: the player's
 * Refreshes, the minions bought from the Shop and sold, and the round each Tier was reached. Read for display only (the
 * spectate bar, a post-run summary); nothing in the sim reads them, so they can never move an outcome.
 *
 * ONE place writes it: `reduce`, by DIFF of the action's input and output state, so every path that reaches an accepted
 * Refresh / buy / sale / tier rise is counted the same way (free rolls, Window Shopping, a hero power that tiers up) and a
 * refused action (the same state back) counts nothing. Deterministic: plain data from the action and the two states.
 */
import type { RunState } from './state';

export interface DisplayTally {
  /** Refreshes the player pressed (free ones too). */
  rolls?: number;
  /** Minions bought from the Shop (a Shop spell is not a minion). */
  bought?: number;
  /** Cards sold (board or hand). */
  sold?: number;
  /** The round (`wave`) each Tier was first reached, keyed by Tier: `{ 2: 3, 3: 5 }` is Tier 2 on round 3, Tier 3 on 5. */
  tierWave?: Record<number, number>;
}

/** The tally after an action. Pure: returns `next.tally` unchanged when nothing counted, else a new object. */
export function tallyAfter(prev: RunState, next: RunState, action: { type: string; uid?: string }): DisplayTally | undefined {
  if (next === prev) return next.tally;
  let t = next.tally;
  const bump = (k: 'rolls' | 'bought' | 'sold'): void => { t = { ...t, [k]: (t?.[k] ?? 0) + 1 }; };
  if (action.type === 'roll') bump('rolls');
  else if (action.type === 'sell') bump('sold');
  else if (action.type === 'buy' && action.uid && prev.shop.some((c) => c.uid === action.uid)) bump('bought');
  if (next.tier > prev.tier) {
    const tw: Record<number, number> = { ...(t?.tierWave ?? {}) };
    for (let k = prev.tier + 1; k <= next.tier; k++) if (tw[k] === undefined) tw[k] = next.wave;
    t = { ...t, tierWave: tw };
  }
  return t;
}
