/**
 * THE GAME SO FAR (owner 2026-12-04, R-SPECTATE-GAMESOFAR-01: "what exactly does the bottom area show? how can we make
 * that a bit more interesting? can we add stats for the game so far like apm w/l fights, gold spent etc? it looks barren
 * and pointless rn"). Pure: the spectate bar's numbers, derived from the WATCHED RUN the spectator already holds (the
 * player's whole run less its secrets, `versus/spectatorView.ts`), plus the listing's APM. Nothing is invented: a value
 * the run does not carry is left out (`null`), never estimated.
 *
 *  - The fights: the lobby's own log (`run.lobby.encounters`), the player's seat's rows that were fought, in round
 *    order, with the damage dealt and taken (the lobby charged them: round-capped, Armor first). A run with no lobby
 *    falls back to `run.history` (outcomes only, no damage).
 *  - Gold spent (`goldSpent`), Triples (`triplesMade`), and the display tally (`tally`, sim displayTally.ts):
 *    Refreshes, minions bought and sold, and the round each Tier was reached.
 */
import type { CombatOutcome } from '@game/core';
import type { RunState } from '@game/sim';

export interface FightPip { round: number; outcome: CombatOutcome; dealt: number | null; taken: number | null }
export interface Streak { kind: 'win' | 'lose'; n: number }
export interface GameSoFar {
  fights: FightPip[];
  w: number; l: number; t: number;
  /** The run of the same result at the end of the log (wins or losses; a tie ends it). Null under 2. */
  streak: Streak | null;
  /** Totals over the fights (null when the log carries no damage). */
  dealt: number | null; taken: number | null;
  gold: number;
  triples: number;
  rolls: number | null; bought: number | null; sold: number | null;
  /** The latest Tier reached after the first, and its round. Null before any tier-up the tally saw. */
  tierUp: { tier: number; round: number } | null;
}

type Src = Pick<RunState, 'lobby' | 'history' | 'goldSpent' | 'triplesMade' | 'tally'>;

const flip = (o: CombatOutcome): CombatOutcome => (o === 'win' ? 'lose' : o === 'lose' ? 'win' : 'draw');

/** The player's fights, oldest first. */
export function fightsOf(run: Pick<RunState, 'lobby' | 'history'>): FightPip[] {
  const lobby = run.lobby;
  const me = lobby?.seats[0]?.id;
  if (lobby && me) {
    const out: FightPip[] = [];
    for (const e of lobby.encounters) {
      if (!e.fought) continue;
      if (e.a === me) out.push({ round: e.round, outcome: e.outcome, dealt: e.damageToB, taken: e.damageToA });
      else if (e.b === me) out.push({ round: e.round, outcome: flip(e.outcome), dealt: e.damageToA, taken: e.damageToB });
    }
    return out.sort((x, y) => x.round - y.round);
  }
  return (run.history ?? []).map((o, i) => ({ round: i + 1, outcome: o, dealt: null, taken: null }));
}

export function streakOf(fights: readonly FightPip[]): Streak | null {
  const last = fights[fights.length - 1];
  if (!last || last.outcome === 'draw') return null;
  let n = 0;
  for (let i = fights.length - 1; i >= 0 && fights[i]!.outcome === last.outcome; i--) n++;
  return n >= 2 ? { kind: last.outcome, n } : null;
}

export function gameSoFar(run: Src): GameSoFar {
  const fights = fightsOf(run);
  let w = 0, l = 0, t = 0, dealt = 0, taken = 0, dmg = false;
  for (const f of fights) {
    if (f.outcome === 'win') w++; else if (f.outcome === 'lose') l++; else t++;
    if (f.dealt != null) { dealt += f.dealt; dmg = true; }
    if (f.taken != null) taken += f.taken;
  }
  const tw = run.tally?.tierWave;
  let tierUp: GameSoFar['tierUp'] = null;
  if (tw) for (const [k, v] of Object.entries(tw)) { const tier = Number(k); if (!tierUp || tier > tierUp.tier) tierUp = { tier, round: v }; }
  const tally = run.tally;
  return {
    fights, w, l, t, streak: streakOf(fights),
    dealt: dmg ? dealt : null, taken: dmg ? taken : null,
    gold: run.goldSpent ?? 0,
    triples: run.triplesMade ?? 0,
    // The tally exists from the first counted action; a run from before it carries none (null, not 0).
    rolls: tally ? tally.rolls ?? 0 : null,
    bought: tally ? tally.bought ?? 0 : null,
    sold: tally ? tally.sold ?? 0 : null,
    tierUp,
  };
}
