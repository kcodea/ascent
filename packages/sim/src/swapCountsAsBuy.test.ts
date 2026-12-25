/**
 * SWAP AND BUY (owner ruling 2026-12-03, R-SWAP-BUY-01): "I don't want a swapped in minion to count as bought. I want a
 * minion on my board I swap out and then buy to count though".
 *
 * Darah's Swap and the Displacement spell share `swapWithTavern`. The minion a swap brings IN is a placement, not a buy:
 * no on-buy trigger fires. The minion a swap sends OUT waits in the Shop as a held offer, and buying it back is a full,
 * normal buy: Transcription's copy, the first-buy copy, the board's on-buy watchers and every buy counter.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, heldOfferPrice, offerBuyPrice, reduce, type Action, type BoardCard, type RunState, type ShopCard } from './index';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const offer = (uid: string, cardId: string, over: Partial<ShopCard> = {}): ShopCard => ({ uid, cardId, cost: 3, ...over } as ShopCard);
const darah = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'darah'), phase: 'recruit', embers: 20, hand: [], wave: 3, cardsBoughtThisTurn: 0, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const swap = (s: RunState, uid: string): RunState => act(s, { type: 'heroPower', uid });
const quest = () => [{ questId: 'q_teleport_summit', progress: 0, completed: false }] as RunState['activeQuests'];
/** Swap `stray` (uid a) out for the Shop's Pack Leader, then buy the stray back. */
const swapOutThenRebuy = (over: Partial<RunState>): { swapped: RunState; rebought: RunState } => {
  const swapped = swap(darah({ board: [body('a', 'stray')], shop: [offer('o', 'pack')], ...over }), 'a');
  const held = swapped.shop.find((o) => o.held)!;
  expect(held.cardId).toBe('stray');
  return { swapped, rebought: act(swapped, { type: 'buy', uid: held.uid }) };
};

describe('A swapped-IN minion is not bought (R-SWAP-BUY-01)', () => {
  it('no Transcription copy, no first-buy copy, no buy counters, no on-buy watchers', () => {
    const s0 = darah({
      board: [body('a', 'sandbag'), body('b', 'broker')], shop: [offer('o', 'stray')],
      runeTranscription: 2, dupeFirstBuyEachTurn: true, activeQuests: quest(),
    });
    const s = swap(s0, 'a');
    expect(s.board.map((c) => c.cardId)).toEqual(['stray', 'broker']);
    expect(s.hand).toEqual([]);
    expect(s.runeTranscription).toBe(2);
    expect(s.dupeUsedThisTurn ?? false).toBe(false);
    expect(s.cardsBoughtThisTurn).toBe(0);
    expect(s.activeQuests![0]!.progress).toBe(0);
    const b = s.board.find((c) => c.uid === 'b')!;
    expect([b.attack, b.health], 'Brightwing Broker did not hear a buy').toEqual([CARD_INDEX.broker!.attack, CARD_INDEX.broker!.health]);
    expect(s.embers, 'Swap is free and no Shop price is charged').toBe(s0.embers);
  });
});

describe('Buying back a minion you swapped OUT is a full, normal buy (R-SWAP-BUY-01)', () => {
  it('Transcription gives its free extra copy and counts down', () => {
    const { swapped, rebought } = swapOutThenRebuy({ runeTranscription: 2 });
    expect(swapped.runeTranscription, 'the swap itself spent nothing').toBe(2);
    expect(rebought.hand.map((c) => c.cardId)).toEqual(['stray', 'stray']);
    expect(rebought.runeTranscription).toBe(1);
  });

  it('the first-buy copy fires', () => {
    const { rebought } = swapOutThenRebuy({ dupeFirstBuyEachTurn: true });
    expect(rebought.hand.map((c) => c.cardId)).toEqual(['stray', 'stray']);
    expect(rebought.dupeUsedThisTurn).toBe(true);
  });

  it('the counters tick and the on-buy watchers hear it', () => {
    const { swapped, rebought } = swapOutThenRebuy({ activeQuests: quest() });
    expect(swapped.cardsBoughtThisTurn).toBe(0);
    expect(rebought.cardsBoughtThisTurn).toBe(1);
    expect(rebought.activeQuests![0]!.progress).toBe(1);
    // Brightwing Broker on the board hears the buy-back.
    const s1 = swap(darah({ board: [body('a', 'stray'), body('b', 'broker')], shop: [offer('o', 'pack')] }), 'a');
    const s2 = act(s1, { type: 'buy', uid: s1.shop.find((o) => o.held)!.uid });
    const b = s2.board.find((c) => c.uid === 'b')!;
    expect([b.attack, b.health]).toEqual([CARD_INDEX.broker!.attack + 1, CARD_INDEX.broker!.health + 1]);
  });

  it('the bought-back body comes back whole (its own buffs, not rebuilt)', () => {
    const { rebought } = swapOutThenRebuy({ board: [body('a', 'stray', { attack: 9, health: 9 })] });
    const back = rebought.hand.find((c) => c.cardId === 'stray')!;
    expect([back.attack, back.health]).toEqual([9, 9]);
  });
});

/**
 * The buy-back PRICE (owner 2026-12-03): "if there's a rule you have from a rune or ancient or something that all shop
 * minions or something like after x purchases or first purchase and it meets those rules then it should work", but a
 * swapped-out minion never inherits a discount stamped onto a particular Shop offer.
 */
describe('The buy-back price: rule-based discounts apply, offer-stamped ones do not (R-SWAP-BUY-01)', () => {
  /** Swap the stray out, then set `over` on the run and `stamp` on the held offer before the buy-back. */
  const heldRun = (over: Partial<RunState> = {}, stamp: Partial<ShopCard> = {}): { s: RunState; uid: string } => {
    const swapped = swap(darah({ board: [body('a', 'stray')], shop: [offer('o', 'pack')] }), 'a');
    const uid = swapped.shop.find((o) => o.held)!.uid;
    return { s: { ...swapped, ...over, shop: swapped.shop.map((o) => (o.uid === uid ? { ...o, ...stamp } : o)) } as RunState, uid };
  };
  const shown = (s: RunState, uid: string): number => offerBuyPrice(s, s.shop.find((o) => o.uid === uid)!).cost;
  const charged = (s: RunState, uid: string): number => s.embers - act(s, { type: 'buy', uid }).embers;

  it('no rule: the flat buy-back price, shown and charged alike', () => {
    const { s, uid } = heldRun();
    expect(shown(s, uid)).toBe(3);
    expect(heldOfferPrice(s, s.shop.find((o) => o.uid === uid)!)).toBe(3);
    expect(charged(s, uid)).toBe(3);
  });

  it('a one-shot rule discount (Cadence) applies, is shown, and is spent', () => {
    const { s, uid } = heldRun({ cadenceMinionOff: 1 });
    expect(shown(s, uid)).toBe(2);
    expect(charged(s, uid)).toBe(2);
    expect(act(s, { type: 'buy', uid }).cadenceMinionOff).toBeUndefined();
  });

  it('a "first minion each turn is free" rule applies and spends the turn\'s free buy', () => {
    const { s, uid } = heldRun({ questFreeFirstBuy: true });
    expect(shown(s, uid)).toBe(0);
    const t = act(s, { type: 'buy', uid });
    expect(s.embers - t.embers).toBe(0);
    expect(t.freeBuyUsedThisTurn).toBe(true);
  });

  it('a standing "Shop minions cost 1 less" rune (Wholesale) applies', () => {
    const { s, uid } = heldRun({ questFlags: { runeWholesale: true } } as Partial<RunState>);
    expect(shown(s, uid)).toBe(2);
    expect(charged(s, uid)).toBe(2);
  });

  it('a set-price rule lowers the buy-back but never raises it', () => {
    const low = heldRun({ minionCostOverride: 1 });
    expect(shown(low.s, low.uid)).toBe(1);
    expect(charged(low.s, low.uid)).toBe(1);
    const high = heldRun({ minionCostOverride: 5 });
    expect(shown(high.s, high.uid)).toBe(3);
    expect(charged(high.s, high.uid)).toBe(3);
  });

  it('offer-stamped discounts (a set price on the offer, an End of Quarter cut) do not apply', () => {
    const { s, uid } = heldRun({}, { cost: 1, quarterCut: 2 });
    expect(shown(s, uid)).toBe(3);
    expect(charged(s, uid)).toBe(3);
    // …while the same stamps on a fresh offer still work.
    const fresh = darah({ shop: [offer('f', 'stray', { cost: 1, quarterCut: 0 })] });
    expect(offerBuyPrice(fresh, fresh.shop[0]!).cost).toBe(1);
  });
});

describe('A normal buy is unchanged', () => {
  it('Transcription copy, one count, the price charged', () => {
    const s0 = darah({ shop: [offer('o', 'stray', { cost: 3 })], runeTranscription: 2 });
    const s = act(s0, { type: 'buy', uid: 'o' });
    expect(s.hand.map((c) => c.cardId)).toEqual(['stray', 'stray']);
    expect(s.runeTranscription).toBe(1);
    expect(s.cardsBoughtThisTurn).toBe(1);
    expect(s0.embers - s.embers).toBe(3);
  });
});

describe('A swap says who made it, for its colours (R-FX-SWAP-PORTAL-01)', () => {
  const at = { board: [body('a', 'stray')], shop: [offer('o', 'pack')] };
  it('Darah\'s own Swap, then the Displacement spell', () => {
    const s = swap(darah(at), 'a');
    expect(s.swapFxBy).toBe('hero');
    const d = CARD_INDEX.displacement!, spell = { uid: 'd', cardId: d.id, tribe: d.tribe, attack: 0, health: 0, keywords: [], golden: false } as BoardCard;
    const cast = act({ ...s, hand: [spell] }, { type: 'play', uid: 'd', targetUid: s.board[0]!.uid } as Action);
    expect(cast.swapFxSeq).not.toBe(s.swapFxSeq);
    expect(cast.swapFxBy).toBe('spell');
  });
});
