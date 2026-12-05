/**
 * TURN COUNTDOWNS: one shape for every "this happens in N turns" badge (owner ask 2026-12-03, R-TEXT-TURN-PIPS-01).
 *
 * The UI draws every turn countdown as a row of pips that fill as turns pass (`TurnPips` in @game/ui). The numbers
 * it draws come from HERE, from the same rules (and the same constants) the engine fires on, so a badge can never
 * drift from what actually happens. The UI never re-derives a cadence.
 *
 * The shape is two numbers:
 *  - `period`: the length of the whole wait (a power every 3rd turn = 3; Runesmith's turn-5 forge = 5);
 *  - `turnsLeft`: how many turn ENDS still have to pass before it fires or opens. 0 means it fires at the END of
 *    THIS turn (a due End of Turn cadence in the Shop: "ready"). Something that opens at the START of turn N reads
 *    1 on turn N - 1 and has already happened on turn N.
 *
 * Pips filled = `period - turnsLeft`, so each turn lights one more pip and the last pip lights on the turn it fires.
 */
import type { RunState } from './state';
import type { HeroPowerKind } from './heroes';
import { ancientSecondHandCountdown, commissionDelayOf } from './ancients';
import { ROSSLER_PICK_WAVE } from './rossler';

export interface TurnCountdown {
  /** The length of the whole wait, in turns (>= 1). */
  period: number;
  /** Turn ends still to pass before it fires or opens. 0 = it fires at the end of THIS turn. */
  turnsLeft: number;
  /**
   * It pays at the START of a turn (a rune's turn-setup cadence), so in the Shop `turnsLeft` never reaches 0: the
   * payout lands the moment this turn ends. Such a countdown is ARMED at `turnsLeft` 1, the turn before it pays, the
   * way Voss arms the turn he fires (owner report 2026-12-04, R-RUNE-CADENCE-ARMED-01).
   */
  atStart?: boolean;
}

/** Runesmith's own Basic Runeforge opens at the start of this turn. The reducer opens it on exactly this wave. */
export const RUNESMITH_FORGE_WAVE = 5;
/** Aster's Preparation: after a use, the power is locked for this many turns. The reducer sets exactly this lock. */
export const PREPARATION_LOCK_TURNS = 2;
/** RETIRED Fi (lesser quest): her turn-4 offer. `quests.ts` resolves old saves on exactly this wave. */
export const LESSER_QUEST_WAVE = 4;
/** RETIRED Coran (Pathfinder): his turn-10 offer. `quests.ts` resolves old saves on exactly this wave. */
export const PATHFINDER_WAVE = 10;
/** RETIRED Gildmaster passive: every 4th turn. */
export const RECURRING_GOLDCRAFTER_EVERY = 4;
/** Rune of the Summit pays on these turns (owner 2026-11-23, Set 3 rune review). The engine and the UI badge read it. */
export const SUMMIT_TURNS: readonly number[] = [9, 11];

const cd = (period: number, turnsLeft: number): TurnCountdown => {
  const p = Math.max(1, Math.round(period));
  return { period: Math.max(p, turnsLeft), turnsLeft: Math.max(0, Math.round(turnsLeft)) };
};

/**
 * An End of Turn cadence on a minion (Bellringer Voss, Frontdrake, Money Maker, Stonehorn Archivist): `eotTick`
 * advances once per End of Turn on the board and the effect fires on the End of Turn that lands it on a multiple of
 * `every` (the factories' `tick % every === 0` after the advance). In the Shop (`turnEnded` false) this turn's End of
 * Turn is still ahead, so a copy one tick shy of the multiple fires at the end of this turn (turnsLeft 0). In combat
 * (`turnEnded` true) the turn's End of Turn has already advanced the tick, so the count runs from the next turn.
 */
export function endOfTurnCadenceCountdown(eotTick: number, every: number, turnEnded = false): TurnCountdown {
  const e = Math.max(1, Math.round(every));
  const t = Math.max(0, Math.floor(eotTick));
  const turnsLeft = turnEnded ? e - (t % e) : (e - 1) - (t % e);
  return cd(e, turnsLeft);
}

/** Does an End of Turn cadence fire at the End of Turn that advances `eotTick` from `tickBefore`? The factories' rule. */
export function endOfTurnCadenceDue(tickBefore: number, every: number): boolean {
  return endOfTurnCadenceCountdown(tickBefore, every, false).turnsLeft === 0;
}

/**
 * A HERO POWER's turn countdown, or null when the power has none showing right now. Every branch reads the state the
 * engine gates on (`lockTurns` is the live lock: `ancientDiceLockTurns` / `heroPowerLockTurns`, which already fold
 * Gambler × Death's mid-fight Avenges). The visibility rules are the badge's old ones, unchanged.
 */
export function heroPowerTurnCountdown(
  run: RunState, kind: HeroPowerKind, o: { spent?: boolean; lockTurns?: number } = {},
): TurnCountdown | null {
  const wave = Math.max(1, run.wave);
  switch (kind) {
    // Re-Pete's Second Hand: every 3rd turn natively, every 2nd with the Ancient of Time (the engine's own countdown).
    case 'secondHand': { const c = ancientSecondHandCountdown(run); return cd(c.every, c.turnsLeft); }
    // Runesmith: the Basic Runeforge opens at the start of turn 5 (once).
    case 'runeforge': return wave < RUNESMITH_FORGE_WAVE && !o.spent ? cd(RUNESMITH_FORGE_WAVE, RUNESMITH_FORGE_WAVE - wave) : null;
    // Rossler: his Choose One opens at the start of turn 4 (once); after the pick there is no countdown.
    case 'rosslerCharm': return !run.rosslerFace && wave < ROSSLER_PICK_WAVE ? cd(ROSSLER_PICK_WAVE, ROSSLER_PICK_WAVE - wave) : null;
    // Runeguard: the Epic Runeforge booked for `epicForgeWave` (turn 8).
    case 'epicRuneforge': return run.epicForgeWave != null && wave < run.epicForgeWave ? cd(run.epicForgeWave, run.epicForgeWave - wave) : null;
    // Gambler / Aster: the recharge lock. Its period is the lock that was set (the roll, or Preparation's 2).
    case 'dice': case 'preparation': {
      const left = Math.max(0, o.lockTurns ?? 0);
      if (left <= 0) return null;
      const period = kind === 'dice' ? (run.heroDiceRoll ?? left) : PREPARATION_LOCK_TURNS;
      return cd(period, left);
    }
    // Cassen: the commission in flight pays out at the start of `dueWave`; its period is that commission's delay.
    case 'commission': {
      const c = run.commission;
      if (!c) return null;
      return cd(commissionDelayOf(run, c.kind), Math.max(0, c.dueWave - wave));
    }
    // RETIRED powers, kept so old saves still read.
    case 'recurringGoldcrafter': return cd(RECURRING_GOLDCRAFTER_EVERY, (RECURRING_GOLDCRAFTER_EVERY - (wave % RECURRING_GOLDCRAFTER_EVERY)) % RECURRING_GOLDCRAFTER_EVERY);
    case 'lesserQuest': return wave < LESSER_QUEST_WAVE ? cd(LESSER_QUEST_WAVE, LESSER_QUEST_WAVE - wave) : null;
    case 'pathfinder': return wave < PATHFINDER_WAVE ? cd(PATHFINDER_WAVE, PATHFINDER_WAVE - wave) : null;
    default: return null;
  }
}

/**
 * A RUNE's turn countdown (the turn-setup cadences), or null when the rune counts something else. These pay at the
 * START of a turn (the reducer's turn setup adds 1 to the tick and pays when it reaches the cadence), so in the Shop
 * `tick` setups have passed and the payout lands `every - tick` turns from now.
 */
export function runeTurnCountdown(run: RunState, runeId: string): TurnCountdown | null {
  const sot = (tick: number | undefined, every: number): TurnCountdown => ({ ...cd(every, every - Math.min(Math.max(0, tick ?? 0), every)), atStart: true });
  if (runeId === 'rune_summit' && run.runeSummit) {
    const wave = Math.max(1, run.wave);
    const next = SUMMIT_TURNS.find((w) => w > wave);
    if (next == null) return null;
    const prev = [...SUMMIT_TURNS].reverse().find((w) => w <= wave) ?? 0;
    return { ...cd(next - prev, next - wave), atStart: true };
  }
  if (runeId === 'rune_deep' && run.runeDeep && (run.runeDeepEvery ?? 1) > 1) return sot(run.runeDeepTick, run.runeDeepEvery!);
  if (runeId === 'rune_happy_birthday' && run.runeHappyBirthday) return sot(run.giftBirthdayTick, run.giftBirthdayEvery ?? 2);
  if (runeId === 'rune_merry_christmas' && run.runeMerryChristmas && (run.giftChristmasEvery ?? 1) > 1) return sot(run.giftChristmasTick, run.giftChristmasEvery!);
  const cadence = run.runeCadenceGrants?.find((g) => g.sourceId === runeId);
  if (cadence) return sot(cadence.tick, cadence.everyTurns);
  return null;
}

/**
 * A QUEST reward that repeats ("get it again in 2 turns"): the pending grant ticks down at each turn setup and pays
 * when it reaches 0 (`pendingQuestRewards`). Null when nothing is pending.
 */
export function questRepeatCountdown(run: RunState, questId: string, period: number): TurnCountdown | null {
  const p = run.pendingQuestRewards?.find((q) => q.questId === questId);
  if (!p || p.turnsLeft <= 0) return null;
  return { ...cd(period, p.turnsLeft), atStart: true }; // pays at a turn setup: armed the turn before (R-RUNE-CADENCE-ARMED-01)
}
