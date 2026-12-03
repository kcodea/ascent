/**
 * UNRANKED (owner 2026-12-02, R-UNRANKED-01..04). The Unranked tab hosts fun and limited-time modes and LOCATION TRIALS:
 * an ordinary eight-seat lobby that is played at a chosen location (a card set) with an optional rift, and that never
 * moves rank, MMR or Rating.
 *
 *  - A trial is plain data (`UNRANKED_TRIALS`). Turning one on or off is one `enabled` flip, like a rift or a set: the
 *    Unranked tab shows `currentTrial()` (the first enabled entry), START launches it. A run PINS its trial at creation
 *    (`RunState.queue`, `RunState.trialId`, its `setId` and `rift`), so a flip never changes a game in flight or a replay.
 *  - Matchmaking (R-UNRANKED-02): the same seat filling as Ranked (the player's medal band, the seat caps, the tier
 *    limits, generated seats last), over every recorded run of the set, but runs recorded IN UNRANKED are tried first:
 *    the same trial first, then any other Unranked run, then Ranked runs. `unrankedSeatPriority` is that order; the
 *    seated walk keeps the seeded shuffle inside each group, so it stays a pure function of the lobby seed.
 *  - The queue rides every record of the game (`queue`: 'ranked' | 'unranked'), so the weekly Aether Cup can tell
 *    the two apart (R-UNRANKED-04).
 */
import type { SetId } from '@game/content';
import { riftBonusArmor, type RiftId } from '../config';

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

/**
 * The seat-filling preference of an Unranked table (R-UNRANKED-02): 0 = a run recorded in the SAME trial, 1 = any other
 * Unranked run, 2 = a Ranked run (or one from before queues). Lower is tried first.
 */
export function unrankedSeatPriority(run: { queue?: LobbyQueue; trialId?: string }, trialId?: string): number {
  if (run.queue !== 'unranked') return 2;
  return trialId && run.trialId === trialId ? 0 : 1;
}

/** Stable partition by priority: the order inside each group is kept, so a seeded shuffle stays a seeded shuffle. */
export function preferBy<T>(list: readonly T[], priority: (x: T) => number): T[] {
  return list.map((x, i) => ({ x, i, p: priority(x) })).sort((a, b) => a.p - b.p || a.i - b.i).map((e) => e.x);
}
