/**
 * UNRANKED (owner 2026-12-02, R-UNRANKED-01..04). The Unranked tab hosts fun and limited-time modes and LOCATION TRIALS:
 * an ordinary eight-seat lobby that is played at a chosen location (a card set) with an optional rift, and that never
 * moves rank, MMR or Rating.
 *
 *  - A trial is plain data (`UNRANKED_TRIALS`). Turning one on or off is one `enabled` flip, like a rift or a set: the
 *    Unranked tab shows `currentTrial()` (the first enabled entry), START launches it. A run PINS its trial at creation
 *    (`RunState.queue`, `RunState.trialId`, its `setId` and `rift`), so a flip never changes a game in flight or a replay.
 *  - Matchmaking (R-UNRANKED-02, R-UNRANKED-05; owner 2026-12-02: "ranked should never seat unranked/trial boards ONLY
 *    ranked. yeah trials/unranked should prob get their own pool"): the same seat filling as Ranked (the player's medal
 *    band, the seat caps, the tier limits, generated seats last). A trial table seats runs of ITS OWN trial first, then
 *    Ranked runs; never a run of another trial. A Ranked (or Practice) table never seats an Unranked run at all.
 *    `seatQueuePriority` is that order; the seated walk keeps the seeded shuffle inside each group, so it stays a pure
 *    function of the lobby seed. On the server each trial is its own pool LANE (`trialPoolId`, `pool_runs.pool_id`,
 *    supabase/migrations/2026-12-13-unranked-own-pool.sql) with its own rolling window, and a draw that names no lane
 *    is the Ranked lane (`RANKED_POOL_ID`).
 *  - The queue rides every record of the game (`queue`: 'ranked' | 'unranked'), so the weekly Aether Cup can tell
 *    the two apart (R-UNRANKED-04).
 */
import type { SetId } from '@game/content';
import { riftBonusArmor, type RiftId } from '../config';

/**
 * THE UNRANKED SWITCH (owner 2026-12-02: "let's actually leave unranked out for now - just grey it out. keep the game
 * ranked only as i iron out some of these details", then "it's ok to build up unranked correctly, but don't turn it on
 * yet"; R-UNRANKED-01). While false the Unranked tab is greyed out ("Coming soon"), its START is off, no door starts an
 * Unranked game (`startUnranked` / `startUnrankedThroughGate` refuse), and player copy (the Aether Cup tip) says Ranked
 * games only. Everything else (trials, the trial pool, seat selection, the server lanes) is built and tested: flipping
 * this to true is the one switch that opens Unranked (then update the patch notes).
 */
export const UNRANKED_OPEN = false;

/** Which queue a lobby game was played in. Absent on a lobby run = `ranked` (every lobby before 2026-12-02). */
export type LobbyQueue = 'ranked' | 'unranked';

export interface UnrankedTrial {
  /** Stable id, stamped on the run (`RunState.trialId`) and on every board it records. Never reuse one. */
  id: string;
  /** The player-facing name (no em dashes; short). */
  name: string;
  /** The set the trial is played in (its location). */
  setId: SetId;
  /** The rift every seat plays under, or none. */
  rift?: RiftId;
  /** One short line for the Unranked tab. */
  blurb: string;
  /** What is different, for the Unranked tab: a short lead (a number), a name and one plain line each. */
  rules: readonly { lead: string; title: string; text: string }[];
  /** The on/off switch. The first enabled trial is the one the Unranked tab offers. */
  enabled: boolean;
}

export const UNRANKED_TRIALS: readonly UnrankedTrial[] = [
  // THE FIRST TRIAL (owner 2026-12-02): "The Outskirts (set2) with the Tier 7 rift active". Summit is the only rift that
  // opens Tier 7, and it also gives every hero +10 Armor (`RIFT_BONUS_ARMOR`), which every seat at the table gets too.
  {
    id: 'outskirts-summit',
    name: 'Summit Trial',
    setId: 'set2',
    rift: 'summit',
    blurb: 'The Outskirts, under the Summit rift.',
    rules: [
      { lead: '7', title: 'Tier 7', text: 'The shop goes up to Tier 7.' },
      { lead: '+10', title: 'Armor', text: 'Every hero starts with 10 more Armor. Your opponents too.' },
    ],
    enabled: true,
  },
];

/** The trial the Unranked tab offers now, or null when none is on. */
export function currentTrial(trials: readonly UnrankedTrial[] = UNRANKED_TRIALS): UnrankedTrial | null {
  return trials.find((t) => t.enabled) ?? null;
}

/** A trial by id (enabled or not: a saved game resolves the trial it was started under). */
export function trialById(id: string | undefined | null, trials: readonly UnrankedTrial[] = UNRANKED_TRIALS): UnrankedTrial | null {
  if (!id) return null;
  return trials.find((t) => t.id === id) ?? null;
}

/** The Armor every seat of a trial's table gets on top of its own start (Summit: +10), so both sides stay equal. */
export const trialSeatBonusArmor = (trial: Pick<UnrankedTrial, 'rift'> | null | undefined): number => riftBonusArmor(trial?.rift ?? null);

/** A lobby run's queue: `unranked` when it says so, `ranked` for every other lobby run, null for anything else. */
export function lobbyQueueOf(run: { mode?: string; queue?: LobbyQueue }): LobbyQueue | null {
  if (run.mode !== 'lobby') return null;
  return run.queue === 'unranked' ? 'unranked' : 'ranked';
}

/** The server pool lane of every run not recorded in Unranked (Ranked, and every run from before queues). Mirrors
 *  `pool_runs.pool_id` = 'main' (2026-12-13-unranked-own-pool.sql); a draw that names no lane draws this one. */
export const RANKED_POOL_ID = 'main';

/** The server pool lane of a trial's runs (`pool_lane_of` in 2026-12-13-unranked-own-pool.sql). */
export const trialPoolId = (trialId: string): string => `unranked:${trialId}`;

/**
 * Which recorded runs a table may seat, and in which order (R-UNRANKED-02, R-UNRANKED-05). Lower is tried first; null
 * = never seated at this table.
 *  - A Ranked table (no trial; also Practice and every other lobby): a Ranked run (or one from before queues) is 0, an
 *    Unranked run is NEVER seated (owner 2026-12-02: "ranked should never seat unranked/trial boards ONLY ranked").
 *  - A trial table: a run of the SAME trial is 0, a Ranked run is 1 (the fallback when the trial's own pool is thin),
 *    a run of another trial (or an Unranked run that names no trial) is never seated: each trial is its own pool
 *    ("trials/unranked should prob get their own pool"), and another trial's bent rules made a board this table's
 *    rules never could.
 */
export function seatQueuePriority(run: { queue?: LobbyQueue; trialId?: string }, trialId?: string | null): number | null {
  const unranked = run.queue === 'unranked';
  if (!trialId) return unranked ? null : 0;
  if (!unranked) return 1;
  return run.trialId === trialId ? 0 : null;
}

/** Order a seeded run list for a table (`seatQueuePriority`): the runs it may not seat are dropped, the rest are
 *  grouped by priority with the shuffle order kept inside each group. A list with no Unranked run comes back as it
 *  was (same order), so a Ranked table over a Ranked-only pool is the selection of before, seat for seat. */
export function seatableByQueue<T extends { queue?: LobbyQueue; trialId?: string }>(list: readonly T[], trialId?: string | null): T[] {
  const kept = list.filter((x) => seatQueuePriority(x, trialId) !== null);
  return trialId ? preferBy(kept, (x) => seatQueuePriority(x, trialId)!) : kept;
}

/** Stable partition by priority: the order inside each group is kept, so a seeded shuffle stays a seeded shuffle. */
export function preferBy<T>(list: readonly T[], priority: (x: T) => number): T[] {
  return list.map((x, i) => ({ x, i, p: priority(x) })).sort((a, b) => a.p - b.p || a.i - b.i).map((e) => e.x);
}
