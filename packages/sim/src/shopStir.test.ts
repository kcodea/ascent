/**
 * R-SHOP-STIR-01 (owner 2026-12-20): who buffed which Shop minion. One record for each time a minion, a spell or a rune gives the Shop's
 * minions stats, naming the giver, the minions that got it and exactly what each got. An Equipment and a Ruby leave none.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, RUNE_INDEX } from '@game/content';
import { createRun, reduce, reduceWithPresentation, type Action, type BoardCard, type RunState, type ShopCard } from './index';
import { offerBuyStats } from './recruit';

const unit = (uid: string, cardId: string, golden = false): BoardCard => {
  const c = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden } as BoardCard;
};
const offer = (uid: string, cardId = 'stray'): ShopCard => ({ uid, cardId });
const shopOf = (n: number): ShopCard[] => Array.from({ length: n }, (_, i) => offer(`s${i + 1}`));
const at = (x: Partial<RunState>): RunState => ({ ...createRun(1), phase: 'recruit', embers: 40, tier: 6, board: [], hand: [], shop: shopOf(3), ...x });
const stirs = (s: RunState) => s.shopStirFx ?? [];

/** The one promise the effect rests on: what the records say is what the Shop gained. */
function addsUp(before: RunState, after: RunState): void {
  for (const o of after.shop) {
    const was = before.shop.find((x) => x.uid === o.uid);
    if (!was) continue;
    const a = offerBuyStats(before, was), b = offerBuyStats(after, o), got = stirs(after).flatMap((r) => r.hits).filter((h) => h.uid === o.uid);
    expect([o.uid, got.reduce((n, h) => n + h.attack, 0), got.reduce((n, h) => n + h.health, 0)]).toEqual([o.uid, b.attack - a.attack, b.health - a.health]);
  }
}
const act = (s: RunState, a: Action): RunState => { const n = reduce(s, a); addsUp(s, n); return n; };

describe('a minion gives it', () => {
  it('Contract Butcher: the whole Shop, from him', () => {
    const n = act(at({ hand: [unit('b', 'dm_butcher')] }), { type: 'play', uid: 'b', toIndex: 0 });
    expect(stirs(n)).toMatchObject([{ kind: 'minion', sourceUid: 'b', cardId: 'dm_butcher', all: true }]);
    expect(stirs(n)[0]!.hits.map((h) => h.uid)).toEqual(['s1', 's2', 's3']);
    expect(n.shopStirFxSeq).toBe(1);
  });
  it('Market Tormentor: only the right-most one', () => {
    const n = act(at({ hand: [unit('t', 'dm_tormentor')] }), { type: 'play', uid: 't', toIndex: 0 });
    expect(stirs(n)).toMatchObject([{ kind: 'minion', sourceUid: 't', all: false, hits: [{ uid: 's3' }] }]);
  });
  it('Drakko: the repeat is its own record, and his repeat says which one', () => {
    const n = act(at({ hand: [unit('t', 'dm_tormentor')], board: [unit('d', 'drummer')] }), { type: 'play', uid: 't', toIndex: 0 });
    expect(stirs(n)).toHaveLength(2);
    expect(n.shoutAgainFx?.map((r) => r.stir)).toEqual([[1, 2]]);
  });
  it('the next action starts clean', () => {
    const n = act(at({ hand: [unit('b', 'dm_butcher')] }), { type: 'play', uid: 'b', toIndex: 0 });
    const m = reduce(n, { type: 'roll' });
    expect(stirs(m)).toEqual([]);
    expect(m.shopStirFxSeq).toBe(1);
  });
});

describe('a rune gives it (owner 2026-12-23)', () => {
  const threshold = (id: string, x: object): Partial<RunState> => ({ ownedRunes: [id], runeThresholds: [{ sourceId: id, tick: 0, ...x }] as never });
  const chorus = threshold('rune_merchants_chorus', { meter: 'shout', per: 1, buff: { target: 'shopTurn', attack: 3, health: 3 } });
  it("Merchant's Chorus: the whole Shop, from the rune, beside what the Shout itself gave", () => {
    const n = act(at({ hand: [unit('b', 'dm_butcher')], ...chorus }), { type: 'play', uid: 'b', toIndex: 0 });
    expect(stirs(n)).toHaveLength(2);
    expect(stirs(n)[1]).toEqual({ kind: 'rune', cardId: 'rune_merchants_chorus', runeId: 'rune_merchants_chorus', all: true, hits: ['s1', 's2', 's3'].map((uid) => ({ uid, attack: 3, health: 3 })) });
  });
  it("Merchant's Chorus with Drakko: one for each Shout", () => {
    const n = act(at({ hand: [unit('b', 'dm_butcher')], board: [unit('d', 'drummer')], ...chorus }), { type: 'play', uid: 'b', toIndex: 0 });
    expect(stirs(n).filter((r) => r.kind === 'rune')).toHaveLength(2);
  });
  it('Showcase: only the right-most one', () => {
    const n = act(at({ hand: [unit('b', 'dm_butcher')], ...threshold('rune_showcase', { meter: 'shout', per: 1, buff: { target: 'shopRightmost', attack: 4, health: 4 } }) }), { type: 'play', uid: 'b', toIndex: 0 });
    expect(stirs(n)[1]).toMatchObject({ kind: 'rune', runeId: 'rune_showcase', all: false, hits: [{ uid: 's3', attack: 4, health: 4 }] });
  });
  it('Collections and Drunk Shopkeeper: the whole Shop, from the rune', () => {
    const sold = act(at({ board: [unit('b', 'dm_butcher')], ownedRunes: ['rune_collections'], questFlags: { runeCollections: true } as never }), { type: 'sell', uid: 'b' });
    expect(stirs(sold)).toMatchObject([{ kind: 'rune', runeId: 'rune_collections', all: true }]);
    const ale = act(at({ hand: [unit('sp', 'wo_attack')], board: [unit('b', 'dm_butcher')], ownedRunes: ['rune_drunk_shopkeeper'], questFlags: { runeDrunkShopkeeper: true } as never }), { type: 'play', uid: 'sp', targetUid: 'b' } as Action);
    expect(stirs(ale).filter((r) => r.kind === 'rune')).toMatchObject([{ runeId: 'rune_drunk_shopkeeper', all: true }]);
  });
  const buy = (id: string, x: Partial<RunState> = {}): RunState => act(at({ runeforgeOffer: [id], runeforgeDiscounts: [RUNE_INDEX[id]!.cost], freeRolls: 0, ...x } as Partial<RunState>), { type: 'buyRune', index: 0 } as Action);
  it('Wheel and Shop Madness: the pick itself (R-RUNE-SHOP-MIST-01)', () => {
    expect(stirs(buy('rune_wheel'))).toMatchObject([{ kind: 'rune', runeId: 'rune_wheel', all: true }]);
    expect(stirs(buy('rune_shop_madness')).filter((r) => r.kind === 'rune')).toMatchObject([{ runeId: 'rune_shop_madness', all: true }]);
  });
  it('Liquidation and the Aftermarket: the right-most minion takes what the sold one gave; Embers: a refresh', () => {
    for (const id of ['rune_liquidation', 'rune_aftermarket']) {
      const held = buy(id, { board: [unit('b', 'dm_butcher')] }), n = act({ ...held, shop: shopOf(3) }, { type: 'sell', uid: 'b' });
      expect(stirs(n), id).toMatchObject([{ kind: 'rune', runeId: id, all: false, hits: [{ uid: 's3' }] }]);
    }
    const rolled = reduce({ ...buy('rune_embers'), embers: 40, shop: shopOf(3) }, { type: 'roll' });
    expect(stirs(rolled)).toMatchObject([{ kind: 'rune', runeId: 'rune_embers', hits: [{ attack: 0 }] }]);
    expect(rolled.shop.some((o) => o.uid === stirs(rolled)[0]!.hits[0]!.uid)).toBe(true);
  });
  it('End of Turn: the Shop change says which rune gave how much of it', () => {
    const defiler = Object.values(CARD_INDEX).find((c) => c.name === 'Soul Defiler')!.id;
    const s = at({ setId: 'set2', board: [unit('d', defiler)], ...threshold('rune_infernal_ink', { meter: 'spellCast', per: 1, buff: { target: 'shop', attack: 1, health: 1 } }) });
    expect(JSON.stringify(reduceWithPresentation(s, { type: 'faceOmen' } as Action, true).batch)).toContain('"runes":[{"id":"rune_infernal_ink","attack":1,"health":1}]');
  });
  it('a rune that gives the Shop nothing leaves none', () => {
    const n = act(at({ hand: [unit('b', 'dm_butcher')], ...threshold('rune_x', { meter: 'shout', per: 1, buff: { target: 'spells', attack: 1, health: 1 } }) }), { type: 'play', uid: 'b', toIndex: 0 });
    expect(stirs(n).filter((r) => r.kind === 'rune')).toEqual([]);
  });
});

describe('a spell gives it', () => {
  const cast = (cardId: string, x: Partial<RunState> = {}, targetUid?: string): RunState =>
    act(at({ hand: [unit('sp', cardId)], ...x }), { type: 'play', uid: 'sp', ...(targetUid ? { targetUid } : {}) } as Action);
  it('Staff of Guel: the whole Shop, from the player', () => {
    const n = cast('staffofguel');
    expect(stirs(n)).toEqual([{ kind: 'spell', cardId: 'staffofguel', all: true, hits: ['s1', 's2', 's3'].map((uid) => ({ uid, attack: 3, health: 3 })) }]);
  });
  it('Picnic: only the right-most one', () => {
    expect(stirs(cast('sp_picnic'))).toMatchObject([{ kind: 'spell', cardId: 'sp_picnic', all: false, hits: [{ uid: 's3' }] }]);
  });
  it('a Shop with one minion in it still takes a whole-Shop buff as one', () => {
    expect(stirs(cast('staffofguel', { shop: shopOf(1) }))).toMatchObject([{ all: true, hits: [{ uid: 's1' }] }]);
  });
  it('a targeted spell cast on a Shop minion', () => {
    const n = cast('spiritfire', {}, 's2');
    expect(stirs(n)).toMatchObject([{ kind: 'spell', cardId: 'spiritfire', all: false, hits: [{ uid: 's2' }] }]);
  });
  it('Veinstorm\'s Rubies have their own gem: no record', () => {
    const n = reduce(at({ hand: [unit('sp', 'veinstorm')] }), { type: 'play', uid: 'sp' });
    expect(n.veinstormFxSeq).toBe(1);
    expect(stirs(n)).toEqual([]);
  });
  it('nothing in the Shop: no record', () => {
    expect(stirs(cast('staffofguel', { shop: [] }))).toEqual([]);
  });
});
