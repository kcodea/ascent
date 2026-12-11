/**
 * UNRANKED (owner 2026-12-02, R-UNRANKED-01..04). The Unranked tab hosts fun and limited-time modes and LOCATION TRIALS:
 * an ordinary eight-seat lobby that is played at a chosen location (a card set) with an optional rift, and that never
 * moves rank, MMR or Rating.
 *
 *  - A trial is plain data (`UNRANKED_TRIALS`). Turning one on or off is one `enabled` flip, like a rift or a set: the
 *    Unranked tab shows `currentTrial()` (the first enabled entry), START launches it. A run PINS its trial at creation
 *    (`RunState.queue`, `RunState.trialId`, its `setId` and `rift`), so a flip never changes a game in flight or a replay.
 *  - Matchmaking (R-UNRANKED-02, R-UNRANKED-05, R-UNRANKED-06): the same seat filling as Ranked (the player's medal
 *    band, the seat caps, the tier limits, generated seats last). An Unranked table is a FREE FOR ALL (owner 2026-12-03:
 *    "for unranked, i think we want it to basically be a free for all. no matter what the game mode/rules/rifts/location
 *    of unranked is, it'll just pull snapshots from both unranked and ranked snapshots."): it seats Ranked runs and runs
 *    of ANY Unranked trial alike, in the seeded shuffle's order. A Ranked (or Practice) table never seats an Unranked run
 *    at all (owner 2026-12-02: "ranked should never seat unranked/trial boards ONLY ranked"). On the server each trial
 *    still RECORDS into its own pool LANE (`trialPoolId`, `pool_runs.pool_id`, supabase/migrations/2026-12-13-unranked-own-pool.sql)
 *    with its own rolling window; a draw that names no lane is the Ranked lane (`RANKED_POOL_ID`), and an Unranked game
 *    draws every lane (`ALL_POOLS`, 2026-12-16-unranked-free-for-all.sql).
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
export const UNRANKED_OPEN = true;
// OPENED 2026-12-11 (owner: "okay let's put unranked in - for now, make unranked run the exact same ranked rules/snapshots at
// the player's current rank settings for opponents"). What it offers now is `STANDARD_UNRANKED` below: Ranked's game, with
// no rank at stake. The Location Trial machinery stays built and is switched off (`enabled: false`).

/** Which queue a lobby game was played in. Absent on a lobby run = `ranked` (every lobby before 2026-12-02). */
export type LobbyQueue = 'ranked' | 'unranked';

export interface UnrankedTrial {
  /** Stable id, stamped on the run (`RunState.trialId`) and on every board it records. Never reuse one. */
  id: string;
  /** The player-facing name (no em dashes; short). */
  name: string;
  /** The set the trial is played in (its location). Absent = the live set, read once when the run is created. */
  setId?: SetId;
  /** RANKED'S OWN GAME (owner 2026-12-11): the table is seated exactly as a Ranked one. Only Ranked-recorded runs, from
   *  the Ranked pool the client already holds, at the player's own medal band. No pool of its own is fetched. */
  rankedTable?: boolean;
  /** The rift every seat plays under, or none. */
  rift?: RiftId;
  /** One short line for the Unranked tab. */
  blurb: string;
  /** What is different, for the Unranked tab: a short lead (a number), a name and one plain line each. */
  rules: readonly { lead: string; title: string; text: string }[];
  /** The on/off switch. The first enabled trial is the one the Unranked tab offers. */
  enabled: boolean;
}

/** THE STANDARD UNRANKED GAME (owner 2026-12-11, R-UNRANKED-07): the live location, no rift, Ranked's rules and Ranked's
 *  recorded opponents at the player's current rank. The only difference from Ranked is that nothing moves your rank. */
export const STANDARD_UNRANKED_ID = 'standard';

export const UNRANKED_TRIALS: readonly UnrankedTrial[] = [
  {
    id: STANDARD_UNRANKED_ID,
    name: 'Unranked',
    rankedTable: true,
    blurb: 'A Ranked game with no rank at stake.',
    rules: [
      { lead: '=', title: 'Ranked rules', text: 'The same game as Ranked, at the same location.' },
      { lead: '8', title: 'Same opponents', text: 'You face players near your own rank.' },
      { lead: '0', title: 'No rank change', text: 'Win or lose, your rank stays where it is.' },
    ],
    enabled: true,
  },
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
    // Off since 2026-12-11: Unranked opened as the standard game above (owner: "for now"). Flip to offer it again.
    enabled: false,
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

/**
 * DOES AN UNRANKED GAME RECORD ITS BOARDS? (owner 2026-12-11: "stop recording unranked boards for now"; R-UNRANKED-08.)
 * While false, a finished Unranked game saves no board to the local library and uploads none: today's Unranked game seats
 * only Ranked runs (R-UNRANKED-07) and a Ranked table never seats an Unranked run (R-UNRANKED-05), so those boards would
 * be stored and never faced. Its Career row, telemetry and Aether Cup points are unchanged. Flip to true when a trial that
 * seats Unranked runs comes back.
 */
export const UNRANKED_RECORDS_BOARDS = false;

/** Whether a finished game's boards are recorded (saved locally and uploaded). Every game but an Unranked one, while
 *  `UNRANKED_RECORDS_BOARDS` is false. */
export function recordsBoards(run: { mode?: string; queue?: LobbyQueue }, unrankedRecords: boolean = UNRANKED_RECORDS_BOARDS): boolean {
  return unrankedRecords || lobbyQueueOf(run) !== 'unranked';
}

/** The server pool lane of every run not recorded in Unranked (Ranked, and every run from before queues). Mirrors
 *  `pool_runs.pool_id` = 'main' (2026-12-13-unranked-own-pool.sql); a draw that names no lane draws this one. */
export const RANKED_POOL_ID = 'main';

/** The server pool lane of a trial's runs (`pool_lane_of` in 2026-12-13-unranked-own-pool.sql). Runs still RECORD here. */
export const trialPoolId = (trialId: string): string => `unranked:${trialId}`;

/** EVERY server pool lane at once: the Ranked lane and every Unranked lane (`p_pool = '*'`,
 *  2026-12-16-unranked-free-for-all.sql, R-UNRANKED-06). What an Unranked game draws its opponents from, whatever its
 *  trial, rules, rift or Location. Never sent by Ranked (an absent `p_pool` stays the Ranked lane only). */
export const ALL_POOLS = '*';

/**
 * Which recorded runs a table may seat (R-UNRANKED-05, R-UNRANKED-06). 0 = seatable; null = never seated at this table.
 *  - A Ranked table (no trial; also Practice and every other lobby): a Ranked run (or one from before queues) is 0, an
 *    Unranked run is NEVER seated (owner 2026-12-02: "ranked should never seat unranked/trial boards ONLY ranked").
 *  - An Unranked table (a trial): EVERY run is 0, Ranked or Unranked, of this trial or any other (owner 2026-12-03: "for
 *    unranked, i think we want it to basically be a free for all ... it'll just pull snapshots from both unranked and
 *    ranked snapshots."). No lane is preferred: the seeded shuffle alone orders them.
 */
export function seatQueuePriority(run: { queue?: LobbyQueue; trialId?: string }, trialId?: string | null): number | null {
  // The standard Unranked game seats what Ranked seats (R-UNRANKED-07): it falls through to the Ranked rule below.
  if (trialId && !trialById(trialId)?.rankedTable) return 0;
  return run.queue === 'unranked' ? null : 0;
}

/** The seeded run list a table may seat (`seatQueuePriority`), in the shuffle's order: a Ranked table drops every
 *  Unranked run; an Unranked table keeps every run. A list with no Unranked run comes back as it was (same order), so a
 *  Ranked table over a Ranked-only pool is the selection of before, seat for seat. */
export function seatableByQueue<T extends { queue?: LobbyQueue; trialId?: string }>(list: readonly T[], trialId?: string | null): T[] {
  return list.filter((x) => seatQueuePriority(x, trialId) !== null);
}
