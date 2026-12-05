/**
 * A LOCKED HAND CARD NEVER TRIPLES (owner ruling 2026-12-05, R-TRIPLE-LOCKED-01). Disco Dan's Setlist tier lock,
 * Brackus's Gold-spent lock and the Hourglass Reserve's turn lock keep the card out of the triple count until the lock
 * ends; the action that ends it combines it right then. Before, a locked pick was pulled into a triple like any copy,
 * which put the card on the board as a Golden before its lock had opened.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';

const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra };
};
const recruit = (over: Partial<RunState>): RunState => ({ ...createRun(1), phase: 'recruit', embers: 40, shop: [], ...over } as RunState);
const goldens = (s: RunState) => [...s.board, ...s.hand].filter((c) => c.cardId === 'alley' && c.golden).length;
const plains = (s: RunState) => [...s.board, ...s.hand].filter((c) => c.cardId === 'alley' && !c.golden).length;

describe('locked hand cards never triple (R-TRIPLE-LOCKED-01)', () => {
  it('a tier-locked copy stays out until the tier up that unlocks it, then combines', () => {
    let s = recruit({
      tier: 2,
      board: [card('a', 'alley'), card('b', 'alley')],
      hand: [card('c', 'alley', { lockedUntilTier: 3 })],
    });
    s = reduce(s, { type: 'roll' });
    expect(goldens(s), 'still locked: no triple').toBe(0);
    expect(plains(s)).toBe(3);
    s = reduce(s, { type: 'upgrade' });
    expect(s.tier).toBe(3);
    expect(goldens(s), 'the tier up opened the lock: the triple lands').toBe(1);
    expect(plains(s)).toBe(0);
  });

  it('a third copy bought while one copy is locked does not pull the locked one in', () => {
    let s = recruit({
      tier: 2,
      board: [card('a', 'alley')],
      hand: [card('c', 'alley', { lockedUntilTier: 4 })],
      shop: [{ uid: 'o1', cardId: 'alley' } as RunState['shop'][number]],
    });
    s = reduce(s, { type: 'buy', uid: 'o1' });
    expect(goldens(s)).toBe(0);
    expect(s.hand.find((c) => c.uid === 'c')?.lockedUntilTier, 'the locked card is still in hand, still locked').toBe(4);
  });

  it('three unlocked copies still triple as before', () => {
    let s = recruit({ tier: 2, board: [card('a', 'alley'), card('b', 'alley')], hand: [], shop: [{ uid: 'o1', cardId: 'alley' } as RunState['shop'][number]] });
    s = reduce(s, { type: 'buy', uid: 'o1' });
    expect(goldens(s)).toBe(1);
  });
});
