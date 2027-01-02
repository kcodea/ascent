/**
 * PACK OPENING: A WHOLE STACK PLAYS ITSELF (R-PROG-PACK-51). Mike, 2027-01-02: "when you click that button, it should start
 * opening the packs from the full card pack opening animation to clicking each card and revealing every single card over
 * and over again, very in an expedited fashion". He picked "Rapid fire" on the playable page "Open all lab" and sent
 * these numbers. Pure data and math, shared by the shell (StackOpener.tsx) and the tests.
 *
 * Common and Rare go at the quick pace. An Epic gets a little longer, never as long as today's opening. A Legendary, an
 * Ancient and a holographic version play at the STANDARD speed, the one a pack opened by hand has: the same turn
 * (cardFlip.ts), the same hold (`bigPullHoldMs`), the same charge and pulse (holoPull.ts).
 */
import type { PackCard } from '@game/progression';
import { flipHalfMs } from './cardFlip';
import { bigPullTier } from './bigPull';
import { HOLO_CHARGE_MS, HOLO_HOLD_MS } from './holoPull';

export const STACK_RUN = {
  /** One pack, from coming up to its cards fanning out (ms). */
  packMs: 1200,
  /** The part of it in which the pack comes up to the middle. The first pack is already there: it waits this long. */
  riseMs: 300,
  /** Between one card's turn and the next. */
  cardMs: 140,
  /** An ordinary card's whole turn. */
  turnMs: 238,
  /** An Epic's turn, and how much longer the next card waits for it. */
  epicTurnMs: 320,
  epicExtraMs: 500,
  /** The look at all five once the last one is up. */
  lookMs: 650,
  /** The fan: one card's slide out to its place, and the gap between two. */
  fanMs: 240,
  fanStaggerMs: 18,
  /** One card's flight to the deck, and the gap between two (the rightmost first). */
  stowMs: 320,
  stowStaggerMs: 40,
  /** The next pack comes up this long after the cards start for the deck. */
  nextMs: 220,
} as const;

/** How a card is played: quick, a little slower, or at the standard speed. */
export type RunPace = 'quick' | 'epic' | 'standard';
export const runPace = (c: PackCard): RunPace =>
  c.holo || bigPullTier(c.rarity) !== 'none' ? 'standard' : c.rarity === 'epic' ? 'epic' : 'quick';

export interface RunCard {
  pace: RunPace;
  /** When its turn starts (ms from the first card's). */
  at: number;
  /** Its whole turn. */
  turn: number;
  /** From its turn's start to the next card's. */
  wait: number;
}

/** Every card's moment, and when the whole row has been seen turning (`end`: the look at all five starts there). */
export function runPlan(cards: readonly PackCard[], bigPullHoldMs: number): { cards: RunCard[]; end: number } {
  let at = 0, end = 0;
  const out = cards.map((c): RunCard => {
    const pace = runPace(c);
    const turn = pace === 'quick' ? STACK_RUN.turnMs : pace === 'epic' ? STACK_RUN.epicTurnMs : 2 * flipHalfMs(c.rarity, c.guaranteed);
    const wait = pace === 'quick' ? STACK_RUN.cardMs
      : pace === 'epic' ? STACK_RUN.cardMs + STACK_RUN.epicExtraMs
        : turn + (c.holo ? HOLO_CHARGE_MS + HOLO_HOLD_MS : bigPullHoldMs);
    const card = { pace, at, turn, wait };
    at += wait;
    end = Math.max(end, at, card.at + turn);
    return card;
  });
  return { cards: out, end };
}
