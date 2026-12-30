/**
 * ANCIENTS × PETE (owner pairings 2026-11-10). Contrabanana (passive): "Every 2 Refreshes, your 2 right-most Shop minions are
 * from the tier above your Shop tier." (owner balance 2026-12-29, was every 3 and 1) A Contrabanana minion is that offer (`ShopCard.banana`, Ancients runs only).
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import {
  ANCIENT_IDS, ANCIENT_REFRESH_AVENGE_FLAG, ancientAvengeCountdown, ancientCombatMods, ancientOfferText, createRun, enableAncients,
  heroPowerText, poolOf, reduce, type AncientId, type BoardCard, type RunState, type ShopCard,
} from './index';
import { defIsTribe, destroyMinionInShop, dominantBoardTribe, makeContext } from './recruit';

const BASE = 'Every **2** Refreshes, your **2** right-most Shop minions are from the tier above your Shop tier.';
const N = (i: number) => ['beatboxer', 'dw_edward', 'attachmentconductor', 'sandbag'][i % 4]!;
const KEYS = ['T', 'DS', 'R', 'W', 'CR', 'V', 'EG'];

const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra };
};
const base = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'pete'), phase: 'recruit', embers: 40, heroReady: true, hand: [], board: [], spell: null, tier: 2, ...over } as RunState);
const picked = (id: AncientId, over: Partial<RunState> = {}): RunState => {
  let s = enableAncients(base(over));
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: [id, ...ANCIENT_IDS.filter((a) => a !== id).slice(0, 2)] } };
  s = reduce(s, { type: 'pickAncient', id });
  expect(s.ancients!.picked).toBe(id);
  return s;
};
const at = (s: RunState, uid: string): BoardCard => s.board.find((c) => c.uid === uid)!;
const bananas = (s: RunState): ShopCard[] => s.shop.filter((o) => o.banana);
const minionOffers = (s: RunState): ShopCard[] => s.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby && !o.starform; });
/** One Refresh away from a Contrabanana (the 2nd Refresh). */
const primed = (s: RunState): RunState => ({ ...s, refreshCount: 1 });

describe('Pete × every Ancient has a written pairing', () => {
  it('all six are written, with no em dash and none of the banned words', () => {
    for (const id of ANCIENT_IDS) {
      const t = ancientOfferText('pete', id);
      expect(t).not.toBe('Not written yet.');
      expect(t).not.toMatch(/—|--|[Oo]ath|climb/);
    }
  });
  it('the Contrabanana mark is stamped on an Ancients run only', () => {
    const plain = reduce(primed(base()), { type: 'roll' });
    expect(plain.shop.some((o) => o.contraband)).toBe(true);
    expect(plain.shop.some((o) => o.banana)).toBe(false);
    const anc = reduce(primed(picked('fortune')), { type: 'roll' });
    expect(bananas(anc).map((o) => CARD_INDEX[o.cardId]!.tier)).toEqual([3, 3]);
  });
});

describe('Pete × DEATH: "Avenge (3): gain a free Refresh."', () => {
  it('Shop: the 3rd friendly death banks a free Refresh', () => {
    let s = picked('death', { board: [card('d', N(0))] });
    expect(heroPowerText(s)).toBe(`${BASE} **Avenge (3):** gain a free Refresh (**3** more to go). Free Refreshes banked: **0**.`);
    s = structuredClone({ ...s, ancients: { ...s.ancients!, tradesDeaths: 2 } });
    destroyMinionInShop(makeContext(s), at(s, 'd'));
    expect(s.freeRolls).toBe(1);
    expect(s.ancients!.tradesDeaths).toBe(0);
  });
  it('combat: the 3rd death in the fight fires it mid-fight and the free Refresh comes home (per combat, R-AVENGE-PER-COMBAT-01: the Shop count never comes in)', () => {
    let s = picked('death', { board: ['a', 'b', 'c'].map((u) => card(u, N(0), { attack: 1, health: 1 })) });
    s = { ...s, ancients: { ...s.ancients!, tradesDeaths: 2 } };
    expect(ancientCombatMods(s).ancientRefreshAvenge).toEqual({ every: 3, tick: 2, flag: ANCIENT_REFRESH_AVENGE_FLAG, label: 'Ancient of Death' });
    expect(ancientAvengeCountdown(s)).toBe(1);
    const free = s.freeRolls ?? 0;
    s = reduce({ ...s, servedBoards: { [s.wave]: { v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 1000, minions: [{ cardId: 'sandbag', attack: 100, health: 1000, keywords: [] }], seed: 1, origin: 'self' } } }, { type: 'faceOmen' });
    s = reduce(s, { type: 'resolveCombat' });
    expect(s.freeRolls).toBe(free + 1);
  });
});

describe('Pete × FORTUNE: "Buying a Contrabanana minion gives a free Refresh."', () => {
  it('buying the Contrabanana minion banks a free Refresh; another minion does not', () => {
    let s = reduce(primed(picked('fortune')), { type: 'roll' });
    expect(heroPowerText(s)).toBe(`${BASE} Buying one of those minions gives a free Refresh. Free Refreshes banked: **0**.`);
    const banana = bananas(s)[0]!;
    const other = minionOffers(s).find((o) => !o.banana)!;
    const t = reduce(s, { type: 'buy', uid: other.uid });
    expect(t.hand.length).toBe(1);
    expect(t.freeRolls ?? 0).toBe(0);
    s = reduce(s, { type: 'buy', uid: banana.uid });
    expect(s.hand.length).toBe(1);
    expect(s.freeRolls).toBe(1);
    expect(heroPowerText(s)).toContain('Free Refreshes banked: **1**.');
  });
  it('without Fortune the buy banks nothing', () => {
    let s = reduce(primed(picked('time')), { type: 'roll' });
    s = reduce(s, { type: 'buy', uid: bananas(s)[0]!.uid });
    expect(s.freeRolls ?? 0).toBe(0);
  });
});

describe('Pete × WAR: "Contrabanana minions gain a random keyword."', () => {
  it('the Contrabanana offer gains one keyword it lacks, and the bought minion keeps it', () => {
    for (let seed = 1; seed <= 10; seed++) {
      let s = reduce({ ...primed(picked('war')), rngCursor: seed * 7919 }, { type: 'roll' });
      const banana = bananas(s)[0]!;
      expect(bananas(s).length).toBe(2);
      for (const b of bananas(s)) {
        expect(b.keywords?.length).toBe(1);
        expect(KEYS, 'never Stealth (owner 2026-12-29)').toContain(b.keywords![0]);
        expect(CARD_INDEX[b.cardId]!.keywords).not.toContain(b.keywords![0]);
      }
      s = reduce(s, { type: 'buy', uid: banana.uid });
      expect(s.hand[0]!.keywords).toContain(banana.keywords![0]);
    }
  });
  it('without War it gains nothing', () => {
    const s = reduce(primed(picked('fortune')), { type: 'roll' });
    expect(bananas(s)[0]!.keywords ?? []).toEqual([]);
  });
});

describe('Pete, base: every 2 Refreshes, the 2 right-most Shop minions (owner 2026-12-29)', () => {
  it('nothing on the 1st Refresh, the two right-most on the 2nd and 4th', () => {
    let s: RunState = { ...picked('fortune'), refreshCount: 0 };
    for (const n of [0, 2, 0, 2]) {
      s = reduce(s, { type: 'roll' });
      const row = minionOffers(s);
      expect(bananas(s).length).toBe(n);
      expect(row.slice(-2).every((o) => (n ? !!o.banana && CARD_INDEX[o.cardId]!.tier === s.tier + 1 : !o.banana))).toBe(true);
      expect(row.slice(0, -2).every((o) => !o.banana)).toBe(true);
    }
  });
});

describe('Pete × GENESIS (owner 2026-12-29): "get an Indy, your Indy\'s only require 4 refreshes."', () => {
  const INDY = 'n3_indy';
  const monkeys = (s: RunState): number => s.shop.filter((o) => o.cardId === 'n3_goldenmonkey').length;
  it('the pick hands over one Indy, and the power says so', () => {
    const s = picked('genesis');
    expect(ancientOfferText('pete', 'genesis')).toBe('Get an **Indy**. Your Indys need only **4** Refreshes.');
    expect(heroPowerText(s)).toBe(`${BASE} You got an **Indy** when this awakened. Your Indys need only **4** Refreshes.`);
    expect([...s.hand, ...s.board].filter((c) => c.cardId === INDY).length).toBe(1);
  });
  it('an Indy pays on the 4th Refresh with Genesis and on the 5th without', () => {
    const pays = (id: AncientId): number => {
      let s: RunState = { ...picked(id, { board: [card('i', INDY)] }), hand: [] };
      for (let n = 1; n <= 6; n++) { s = reduce(s, { type: 'roll' }); if (monkeys(s) > 0) return n; }
      return 0;
    };
    expect(pays('genesis')).toBe(4);
    expect(pays('fortune')).toBe(5);
  });
  it('the 4th Refresh is a Contrabanana too: the Monkey and both upgraded minions share the row', () => {
    let s: RunState = { ...picked('genesis', { board: [card('i', INDY)] }), hand: [], refreshCount: 0 };
    for (let n = 1; n <= 4; n++) s = reduce(s, { type: 'roll' });
    expect([monkeys(s), bananas(s).length]).toEqual([1, 2]);
  });
  it('an Indy already 4 of 5 there at the pick pays on the very next Refresh, never skips past it', () => {
    const s = picked('genesis', { board: [card('i', INDY, { eotTick: 4 })] });
    expect(at(s, 'i').eotTick).toBe(3);
    expect(monkeys(reduce(s, { type: 'roll' }))).toBeGreaterThan(0);
  });
});

describe('Pete × TIME (owner 2026-12-29): "end of turn: upgrade frozen units in the shop by 1 shop tier. (remains frozen)"', () => {
  const fight = (s: RunState): RunState => reduce(reduce({ ...s, board: [card('b', 'sandbag', { health: 999 })], servedBoards: { [s.wave]: { v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 1, minions: [{ cardId: 'sandbag', attack: 0, health: 1, keywords: [] }], seed: 1, origin: 'self' } } }, { type: 'faceOmen' }), { type: 'resolveCombat' });
  const of = (tier: number): string => poolOf(base()).buyable.find((c) => !c.spell && !c.ruby && c.tier === tier && !c.token)!.id;
  const spellId = poolOf(base()).buyable.find((c) => c.spell)?.id ?? 'sparkplug';
  const row = (s: RunState, ids: string[]): RunState => ({ ...s, tier: 3, shop: ids.map((cardId, i) => ({ uid: `o${i}`, cardId })) as ShopCard[] });
  it('every minion in a frozen Shop goes up one tier, in place, and the Shop carries over frozen into the next turn', () => {
    expect(ancientOfferText('pete', 'time')).toBe('**End of Turn:** upgrade each minion in a frozen Shop to a random minion **1** tier higher. The Shop stays frozen.');
    const s0 = { ...row(picked('time'), [of(1), of(2), of(3), of(4)]), frozen: true };
    const s = fight(s0);
    expect(s.phase).toBe('recruit');
    expect(minionOffers(s).slice(0, 4).map((o) => CARD_INDEX[o.cardId]!.tier)).toEqual([2, 3, 4, 5]);
  });
  it('the Shop is still frozen right after the upgrade; a spell and a top-tier minion stay as they were', () => {
    const s0 = { ...row(picked('time'), [of(6), spellId, of(1)]), frozen: true };
    const s = reduce({ ...s0, board: [card('b', 'sandbag', { health: 999 })] }, { type: 'faceOmen' });
    expect(s.frozen).toBe(true);
    expect(s.shop.slice(0, 2).map((o) => o.cardId)).toEqual([of(6), spellId]);
    expect(CARD_INDEX[s.shop[2]!.cardId]!.tier).toBe(2);
  });
  it('a Shop that is not frozen is left alone, and so is a frozen one under another Ancient', () => {
    const ids = [of(1), of(2)];
    const thawed = reduce({ ...row(picked('time'), ids), frozen: false }, { type: 'faceOmen' });
    expect(thawed.shop.map((o) => o.cardId)).toEqual(ids);
    const other = reduce({ ...row(picked('war'), ids), frozen: true }, { type: 'faceOmen' });
    expect(other.shop.map((o) => o.cardId)).toEqual(ids);
  });
});

describe('Pete × BONDS: "Contrabanana minions are of your most common type."', () => {
  it('the Contrabanana minion is drawn from your most common type', () => {
    const probe = base();
    const tribe = probe.tribes.find((t) => poolOf(probe).buyable.some((c) => !c.spell && !c.ruby && c.tier === 3 && defIsTribe(c, t, probe))
      && poolOf(probe).buyable.some((c) => !c.spell && !c.ruby && c.tier <= 2 && c.tribe === t && !c.tribe2))!;
    const body = poolOf(probe).buyable.find((c) => !c.spell && !c.ruby && c.tier <= 2 && c.tribe === tribe && !c.tribe2)!.id;
    for (let seed = 1; seed <= 10; seed++) {
      const s0 = { ...primed(picked('bonds', { board: [card('a', body), card('b', body)] })), rngCursor: seed * 7919 };
      expect(dominantBoardTribe(s0)).toBe(tribe);
      expect(heroPowerText(s0)).toBe(`${BASE} They are of your most common type (**${tribe.charAt(0).toUpperCase()}${tribe.slice(1)}**).`);
      const s = reduce(s0, { type: 'roll' });
      expect(bananas(s).length).toBe(2);
      for (const banana of bananas(s)) {
        expect(CARD_INDEX[banana.cardId]!.tier).toBe(3);
        expect(defIsTribe(CARD_INDEX[banana.cardId], tribe, s)).toBe(true);
      }
    }
  });
  it('an empty board (no type) is the ordinary Contrabanana', () => {
    const s = reduce(primed(picked('bonds')), { type: 'roll' });
    expect(bananas(s).length).toBe(2);
  });
});

describe('Pete × save / restore and determinism', () => {
  it('the same seed upgrades to the same minion with the same keyword, across a JSON round trip', () => {
    const mk = (): RunState => ({ ...primed(picked('war')), rngCursor: 99991 });
    const a = reduce(mk(), { type: 'roll' });
    const b = reduce(JSON.parse(JSON.stringify(mk())) as RunState, { type: 'roll' });
    expect(b.shop).toEqual(a.shop);
    expect(b.rngCursor).toBe(a.rngCursor);
    const back = JSON.parse(JSON.stringify(a)) as RunState;
    expect(bananas(back)[0]!.keywords).toEqual(bananas(a)[0]!.keywords);
  });
});
