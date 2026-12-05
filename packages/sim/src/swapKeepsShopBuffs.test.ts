import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './state';
import { applyRunShopBuff, offerBuyStats, swapWithTavern } from './recruit';
import { reduce } from './reducer';

/**
 * A MINION SWAPPED IN FROM THE SHOP KEEPS THE SHOP'S RUN-WIDE BUFFS (Discord report 2026-12-04, Mike confirmed).
 *
 * Demon Horse's Rally ("+2/+3 to minions in the Shop") grows the run-wide Shop bonus, so every fresh offer shows
 * the extra stats. A buy baked them in, but Swap built the incoming body from base + the offer's own buffs only, so
 * the minion landed smaller than the Shop showed. Swap and buy now share one bake (`bakeShopStatChannels`). The
 * minion Swap sends INTO the Shop still does not gain it (that is intended): it is a held offer, restored whole.
 * R-SWAP-SHOP-BUFFS-01.
 */
const body = (uid = 'm'): BoardCard => ({ uid, cardId: 'sandbag', tribe: 'neutral', attack: 6, health: 5, keywords: [], golden: false });

const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1, 'darah'), setId: 'set2', phase: 'recruit', embers: 99, ...over } as RunState);

const plain = (id: string) => CARD_INDEX[id]!;

describe('Swap keeps the run-wide Shop buffs (R-SWAP-SHOP-BUFFS-01)', () => {
  it('the permanent Shop bonus (Demon Horse) lands on the swapped-in minion, one line per source', () => {
    const s = run({
      board: [body()],
      shop: [{ uid: 's1', cardId: 'gnash' }],
      tavernBuyBonus: { atk: 2, hp: 3 },
      tavernBuyBonusSources: { 'Demon Horse': { atk: 2, hp: 3 } },
    });
    const shown = offerBuyStats(s, s.shop[0]!);
    expect(swapWithTavern(s, s.board[0]!)).toBe(true);
    const inc = s.board[0]!;
    expect(inc.cardId).toBe('gnash');
    expect([inc.attack, inc.health]).toEqual([plain('gnash').attack + 2, plain('gnash').health + 3]);
    expect([inc.attack, inc.health], 'it lands exactly as the Shop showed it').toEqual([shown.attack, shown.health]);
    expect(inc.buffs?.find((b) => b.source === 'Demon Horse')).toMatchObject({ attack: 2, health: 3 });
  });

  it('the this-turn Shop enchant comes along too', () => {
    const s = run({ board: [body()], shop: [{ uid: 's1', cardId: 'gnash' }], tavernBuyBonusTurn: { atk: 4, hp: 4 } });
    swapWithTavern(s, s.board[0]!);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([plain('gnash').attack + 4, plain('gnash').health + 4]);
  });

  it('a gilded offer doubles the base only; the Shop bonus stays single', () => {
    const s = run({ board: [body()], shop: [{ uid: 's1', cardId: 'gnash', golden: true }], tavernBuyBonus: { atk: 2, hp: 3 } });
    const shown = offerBuyStats(s, s.shop[0]!);
    swapWithTavern(s, s.board[0]!);
    const d = plain('gnash');
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([d.attack * 2 + 2, d.health * 2 + 3]);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([shown.attack, shown.health]);
  });

  it('the minion swapped INTO the Shop does not gain the bonus (intended), and swapping it back returns it whole', () => {
    const s = run({ board: [body()], shop: [{ uid: 's1', cardId: 'gnash' }], tavernBuyBonus: { atk: 2, hp: 3 } });
    swapWithTavern(s, s.board[0]!);
    const held = s.shop.find((o) => o.held)!;
    expect([held.held!.attack, held.held!.health]).toEqual([6, 5]);
    expect(offerBuyStats(s, held)).toEqual({ attack: 6, health: 5 });
    // Swap the gnash back out; the only minion offer is the held body, so it must come back.
    swapWithTavern(s, s.board[0]!);
    expect(s.board[0]!.cardId).toBe('sandbag');
    expect([s.board[0]!.attack, s.board[0]!.health], 'no Shop bonus baked onto a held body').toEqual([6, 5]);
  });

  it('a Shop buff cast AFTER the swap (Staff of Guel) also buffs the minion sitting in the Shop, and it keeps it on the way back', () => {
    const s = run({ board: [body()], shop: [{ uid: 's1', cardId: 'gnash' }] });
    swapWithTavern(s, s.board[0]!);
    const held = s.shop.find((o) => o.held)!;
    applyRunShopBuff(s, 3, 3, 'Staff of Guel');
    expect(offerBuyStats(s, held), 'the Shop shows it').toEqual({ attack: 9, health: 8 });
    expect(held.buffs?.find((b) => b.source === 'Staff of Guel')).toMatchObject({ attack: 3, health: 3 });
    swapWithTavern(s, s.board[0]!); // swap it back
    expect(s.board[0]!.cardId).toBe('sandbag');
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([9, 8]);
  });

  it('re-buying the swapped-out minion after Staff of Guel pays the buff once', () => {
    let s = run({ board: [body()], shop: [{ uid: 's1', cardId: 'gnash' }] });
    swapWithTavern(s, s.board[0]!);
    const held = s.shop.find((o) => o.held)!;
    applyRunShopBuff(s, 3, 3, 'Staff of Guel');
    s = reduce(s, { type: 'buy', uid: held.uid });
    const back = s.hand.find((c) => c.cardId === 'sandbag')!;
    expect([back.attack, back.health]).toEqual([9, 8]);
  });

  it('only buffs from AFTER it arrived: a bonus already in place at the swap stays off it', () => {
    const s = run({ board: [body()], shop: [{ uid: 's1', cardId: 'gnash' }], tavernBuyBonus: { atk: 2, hp: 3 } });
    swapWithTavern(s, s.board[0]!);
    const held = s.shop.find((o) => o.held)!;
    applyRunShopBuff(s, 3, 3, 'Staff of Guel');
    expect(offerBuyStats(s, held)).toEqual({ attack: 9, health: 8 });
  });
});
