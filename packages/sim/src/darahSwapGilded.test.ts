import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './state';
import { swapWithTavern } from './recruit';
import { reduce } from './reducer';

/**
 * DARAH CAN SWAP A GILDED MINION (owner 2026-12-18, R-SWAP-GILDED-01). It goes to the Shop whole, gild and all. It
 * already paid its Triple Reward when it was played, so buying it back and playing it again pays none (the Golden
 * Bell `noTripleReward` mark). The Displacement spell still refuses a Gilded minion.
 */
const gilded = (uid = 'g'): BoardCard => {
  const d = CARD_INDEX.sandbag!;
  return { uid, cardId: 'sandbag', tribe: d.tribe, attack: d.attack * 2, health: d.health * 2, keywords: [...d.keywords], golden: true };
};
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'darah'), phase: 'recruit', embers: 99, hand: [], wave: 3, ...over } as RunState);
/** A Triple Reward lands in hand as a `discoverspell` card. */
const rewardsOpen = (s: RunState): number => s.hand.filter((c) => c.cardId === 'discoverspell').length;

describe("Darah's Swap takes a Gilded minion (R-SWAP-GILDED-01)", () => {
  it('Swap sends a Gilded minion to the Shop, marked: no Triple Reward when played again', () => {
    let s = run({ board: [gilded()], shop: [{ uid: 'o', cardId: 'gnash' }] });
    s = reduce(s, { type: 'heroPower', uid: 'g' });
    expect(s.board[0]!.cardId).toBe('gnash');
    const held = s.shop.find((o) => o.held)!;
    expect(held.held!.golden).toBe(true);
    expect(held.held!.noTripleReward).toBe(true);
  });

  it('buying it back and playing it gives no Triple Reward', () => {
    let s = run({ board: [gilded()], shop: [{ uid: 'o', cardId: 'gnash' }] });
    s = reduce(s, { type: 'heroPower', uid: 'g' });
    s = reduce(s, { type: 'buy', uid: s.shop.find((o) => o.held)!.uid });
    const back = s.hand.find((c) => c.cardId === 'sandbag')!;
    expect(back.golden).toBe(true);
    expect(back.noTripleReward).toBe(true);
    const before = rewardsOpen(s);
    s = reduce(s, { type: 'play', uid: back.uid });
    expect(s.board.some((c) => c.cardId === 'sandbag' && c.golden)).toBe(true);
    expect(rewardsOpen(s)).toBe(before);
  });

  it('a Gilded minion that was never swapped still gives its Triple Reward (control)', () => {
    let s = run({ board: [], hand: [gilded('h')] });
    s = reduce(s, { type: 'play', uid: 'h' });
    expect(rewardsOpen(s)).toBe(1);
  });

  it('a plain minion swapped away is not marked', () => {
    const p = { ...gilded(), golden: false, attack: 1, health: 1 };
    let s = run({ board: [p], shop: [{ uid: 'o', cardId: 'gnash' }] });
    s = reduce(s, { type: 'heroPower', uid: 'g' });
    expect(s.shop.find((o) => o.held)!.held!.noTripleReward).toBeUndefined();
  });

  it('the Displacement spell path still refuses a Gilded minion (no RNG spent)', () => {
    const s = run({ board: [gilded()], shop: [{ uid: 'o', cardId: 'gnash' }] });
    const cursor = s.rngCursor;
    expect(swapWithTavern(s, s.board[0]!)).toBe(false);
    expect(s.board[0]!.golden).toBe(true);
    expect(s.rngCursor).toBe(cursor);
  });
});
