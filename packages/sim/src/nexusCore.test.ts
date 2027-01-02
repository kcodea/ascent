/** NEXUS AND THE CORE (owner 2026-12-26): Shards, the Pulse, the Awakenings, what can never happen to the Core. */
import { describe, expect, it } from 'vitest';
import type { CoreState } from '@game/core';
import { NOOP_COLLECTOR } from '@game/core';
import { ALE_IDS } from '@game/core';
import { CARD_INDEX, CORE_AWAKENINGS, CORE_SHARDS, shardNumber } from '@game/content';
import { addShard, ANCIENT_IDS, compileCore, createRun, heroPowerText, reduce, type AncientId, type BoardCard, type RunState } from './index';
import { applyEndOfTurn as endOfTurn, destroyMinionInShop, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';

const core = (over: Partial<CoreState> = {}, card: Partial<BoardCard> = {}): BoardCard => body('core', 'nexuscore', { attack: 0, health: 6, core: { pulse: 1, shards: {}, given: {}, bought: 0, awake: [], ...over }, ...card });
const run = (left: BoardCard[], c: BoardCard, right: BoardCard[], over: Partial<RunState> = {}): RunState => {
  const s = { ...createRun(7, 'nexus'), phase: 'recruit', embers: 20, hand: [], shop: [], spell: null, ...over, board: [...left, c, ...right] } as RunState;
  compileCore(s, c);
  return s;
};
const bag = (uid: string, over: Partial<BoardCard> = {}): BoardCard => body(uid, 'sandbag', { attack: 1, health: 1, ...over });
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
/** End of Turn as the reducer runs it (the live run stamped for `addBuff`). */
const applyEndOfTurn = (s: RunState): void => { const prev = stampVaultkeeper(s); try { endOfTurn(s); } finally { restoreVaultkeeper(prev); } };
const stats = (s: RunState, uid: string): number[] => [at(s, uid).attack, at(s, uid).health];
const buy = (s: RunState, id: string): RunState => reduce({ ...s, shop: [{ uid: 'o', cardId: id }] } as RunState, { type: 'buy', uid: 'o' });

describe('the Core', () => {
  it('starts on the board as a 0/3, with a Shard in the first Shop', () => {
    const s = createRun(7, 'nexus') as RunState;
    expect(s.board[0]).toMatchObject({ cardId: 'nexuscore', attack: 0, health: 3, core: { pulse: 1 } });
    for (let seed = 1; seed < 40; seed++) expect((createRun(seed, 'nexus') as RunState).shop.filter((o) => o.cardId.startsWith('shard_')), String(seed)).toHaveLength(1);
  });
  it('End of Turn: Attack left, Health right; only Shards raise it, never turns', () => {
    const s = run([bag('a')], core(), [bag('b')]);
    applyEndOfTurn(s);
    expect([stats(s, 'a'), stats(s, 'b')]).toEqual([[2, 1], [1, 2]]);
    expect(at(s, 'core').core!.pulse).toBe(1);
    for (let i = 0; i < 5; i++) applyEndOfTurn(s);
    expect(at(s, 'core').core!.pulse).toBe(1);
    expect([stats(s, 'a'), stats(s, 'b')]).toEqual([[7, 1], [1, 7]]);
  });
  it('End of Turn reaches every minion on the board: all of the left gains Attack, all of the right Health', () => {
    const s = run([bag('a'), bag('b'), bag('c')], core({ pulse: 4 }), [bag('d'), bag('e')]);
    applyEndOfTurn(s);
    expect(['a', 'b', 'c', 'd', 'e'].map((u) => stats(s, u))).toEqual([[5, 1], [5, 1], [5, 1], [1, 5], [1, 5]]);
    expect(at(s, 'core').attack).toBe(0);
    const edge = run([], core({ pulse: 4 }), [bag('a'), bag('b')]); // the Core moved to the end: Health for everyone
    applyEndOfTurn(edge);
    expect([stats(edge, 'a'), stats(edge, 'b')]).toEqual([[1, 5], [1, 5]]);
  });
  it('Battle Shard: its Rally gives every friendly minion the stats, not just the two beside it', () => {
    const s = run([bag('far', { health: 900 }), bag('a', { health: 900 })], core({ shards: { shard_battle: 1 }, given: { shard_battle: 9 } }, { attack: 5, health: 900 }), [bag('b', { health: 900 })]);
    const buffs = fight(s, foes(1, 0, 5000)).s.lastCombat!.events.filter((e) => e.type === 'buff' && 'attack' in e && e.attack === 9);
    const names = new Set(buffs.map((e) => (e as { target: string }).target));
    expect([...names].sort()).toEqual(['m0', 'm1', 'm2', 'm3']);
  });
  it('comes home from a fight with everything it held', () => {
    const s = run([], core({ pulse: 4, shards: { shard_ember: 1 }, given: { shard_ember: 6 } }), [bag('b')]);
    expect(at(reduce(fight(s, foes(3, 50, 5000)).s, { type: 'resolveCombat' }), 'core').core).toMatchObject({ pulse: expect.any(Number), shards: { shard_ember: 1 }, given: { shard_ember: 6 } });
  });
});

describe('the Core can be sold and destroyed (owner 2026-12-28)', () => {
  const shardsIn = (s: RunState): number => s.shop.filter((o) => o.cardId.startsWith('shard_')).length;
  const gone = (s: RunState): void => {
    expect([...s.board, ...s.hand].some((c) => c.cardId === 'nexuscore')).toBe(false);
    expect(shardsIn(s)).toBe(0);
    let n = { ...s, questOffer: undefined, pendingDeath: undefined } as RunState;
    for (let i = 0; i < 30; i++) { n = reduce({ ...n, embers: 99 }, { type: 'roll' }); expect(shardsIn(n)).toBe(0); }
    expect(shardsIn(reduce(fight({ ...n, board: [bag('z')] } as RunState).s, { type: 'resolveCombat' }))).toBe(0);
  };
  const shard = { uid: 'o', cardId: 'shard_stone' };
  it('sold: Gold for it, the Shard in the Shop goes with it, and none ever comes back', () => {
    const s = run([bag('a')], core(), [], { shop: [shard] });
    const n = reduce(s, { type: 'sell', uid: 'core' });
    expect(n.embers).toBeGreaterThan(s.embers); gone(n);
  });
  it('destroyed by a spell, by Shop damage or by a rune that sells the board: the same', () => {
    let d = reduce(run([bag('a')], core({}, { attack: 20, health: 26 }), [], { hand: [body('d', 'devour')], shop: [shard] }), { type: 'play', uid: 'd', targetUid: 'core' });
    for (let i = 0; i < 4 && d.board.some((c) => c.cardId === 'nexuscore'); i++) d = reduce(d, { type: 'resolveShopDeath' });
    expect(stats(d, 'a')).toEqual([21, 27]); gone(d);
    const s = { ...run([bag('a')], core({ pulse: 4 }), []), tier: 4, runeforgeOffer: ['rune_altar'] } as unknown as RunState;
    gone(reduce(s, { type: 'buyRune', index: 0 }));
  });
  it('its Echo plays when it dies in the Shop, and with Rise it comes back with its Shards', () => {
    const die = (keywords: BoardCard['keywords']): RunState => {
      const s = run([bag('a')], core({ pulse: 5, shards: { shard_ember: 1 }, given: { shard_ember: 6 } }, { keywords }), []);
      const prev = stampVaultkeeper(s); try { destroyMinionInShop({ state: s, collector: NOOP_COLLECTOR } as never, at(s, 'core')); } finally { restoreVaultkeeper(prev); }
      return s;
    };
    expect(stats(die([]), 'a')).toEqual([7, 7]); expect(die([]).board).toHaveLength(1);
    const back = reduce(die(['R']), { type: 'roll' }).board.find((c) => c.cardId === 'nexuscore')!;
    expect(back.core).toMatchObject({ pulse: 5, given: { shard_ember: 6 } }); expect(back.grantedEffects!.some((e) => e.on === 'onDeath')).toBe(true);
  });
  it('a waiting Awakening or Shard choice goes with it', () => {
    const s = run([bag('a')], core(), []); s.heroOffers = [['core:mirror', 'core:giant', 'core:twin'], ['equip:loupe']];
    const n = reduce(s, { type: 'sell', uid: 'core' });
    expect([n.questOffer ?? [], ...(n.heroOffers ?? [])].flat().some((o) => o.startsWith('core:'))).toBe(false);
  });
  it('still never returned to hand or turned into another minion', () => {
    for (const id of ['seconddraft', 'strangerevision']) {
      const s = run([bag('a')], core({}, { attack: 20, health: 26 }), [], { hand: [body('d', id, { attack: 0, health: 1 })], shop: [{ uid: 'o', cardId: 'sandbag' }] });
      const n = reduce(s, { type: 'play', uid: 'd', targetUid: 'core' });
      expect([stats(n, 'core'), n.hand.map((c) => c.uid)], id).toEqual([[20, 26], ['d']]);
    }
    const s = { ...run([bag('a')], core({ pulse: 4 }), []), tier: 4, runeforgeOffer: ['rune_evolution'] } as unknown as RunState;
    expect(at(reduce(s, { type: 'buyRune', index: 0 }), 'core').core!.pulse).toBe(4);
  });
});

describe('one Core, always', () => {
  it('a spell that copies a minion in the Shop never leaves a second one', () => {
    const s = run([], core({ pulse: 4 }), [], { hand: [body('m', 'sp_mirrorimage')] });
    const n = reduce(s, { type: 'play', uid: 'm', targetUid: 'core' });
    expect([...n.board, ...n.hand].filter((c) => c.cardId === 'nexuscore').map((c) => c.core?.pulse)).toEqual([4]);
  });
});

describe('Shards', () => {
  const shards = (s: RunState): string[] => s.shop.filter((o) => o.cardId.startsWith('shard_')).map((o) => o.cardId);
  it('the first Shop of a turn always holds one and a refresh does half the time; other heroes never see one', () => {
    let s = { ...createRun(11, 'nexus'), embers: 900 } as RunState, hits = 0;
    for (let i = 0; i < 400; i++) {
      s = reduce({ ...s, embers: 900 }, { type: 'roll' });
      hits += shards(s).length;
      for (const id of shards(s)) expect(CORE_SHARDS.find((x) => x.id === id)).toMatchObject({ tier: 1 });
    }
    expect(hits).toBeGreaterThan(160); expect(hits).toBeLessThan(240);
    for (let seed = 1; seed < 20; seed++) expect(shards(reduce(fight(createRun(seed, 'nexus') as RunState).s, { type: 'resolveCombat' })), String(seed)).toHaveLength(1);
    let o = { ...createRun(11, 'indy'), embers: 900 } as RunState;
    for (let i = 0; i < 40; i++) { o = reduce({ ...o, embers: 900 }, { type: 'roll' }); expect(shards(o)).toEqual([]); }
  });
  it('a frozen Shop with no Shard still gets the turn\'s one', () => {
    const s = { ...(createRun(5, 'nexus') as RunState) }; s.shop = s.shop.filter((o) => !o.cardId.startsWith('shard_'));
    expect(shards(reduce(fight(reduce(s, { type: 'freeze' })).s, { type: 'resolveCombat' }))).toHaveLength(1);
  });
  it('an Awakening adds its own Shard: always in the first Shop of a turn, half of the ones after it, and no other Awakening\'s; Surge waits for Tier 4', () => {
    let s = { ...run([], core({ awake: ['giant'] }), []), tier: 4 } as RunState; const n: Record<string, number> = {};
    for (let i = 0; i < 1500; i++) { s = reduce({ ...s, embers: 900 }, { type: 'roll' }); for (const id of shards(s)) n[id] = (n[id] ?? 0) + 1; }
    expect(Object.keys(n).sort()).toEqual(['shard_battle', 'shard_ember', 'shard_giant', 'shard_pulse', 'shard_stone', 'shard_surge']);
    const share = n.shard_giant! / Object.values(n).reduce((a, k) => a + k, 0);
    expect(share).toBeGreaterThan(0.43); expect(share).toBeLessThan(0.57);
    for (let i = 1; i < 12; i++) { const f = { ...s, wave: 5, nexus: { wave: 4, offered: 1 }, rngCursor: i * 7919 } as RunState; expect(shards(reduce({ ...f, embers: 900 }, { type: 'roll' }))).toEqual(['shard_giant']); }
  });
  it('goes straight into the Core for its cost, with a full hand, and is not a spell cast', () => {
    const s = run([], core(), [], { hand: Array.from({ length: 10 }, (_, i) => bag(`h${i}`)) });
    const n = buy(s, 'shard_stone');
    expect(n.embers).toBe(19);
    expect(n.hand).toHaveLength(10);
    expect(stats(n, 'core')).toEqual([3, 9]);
    expect(at(n, 'core').keywords).not.toContain('T');
    expect(n.shopSpellsThisTurn ?? 0).toBe(0);
    expect(buy(s, 'shard_ember').embers).toBe(18);
  });
  it('its number is your Shop Tier\'s when you buy it, and never changes after', () => {
    let n = buy(run([], core(), []), 'shard_ember');
    expect(at(n, 'core').core!.given.shard_ember).toBe(1);
    n = buy({ ...n, tier: 6 } as RunState, 'shard_ember');
    expect(at(n, 'core').core).toMatchObject({ shards: { shard_ember: 2 }, given: { shard_ember: 11 } });
    expect(at(n, 'core').grantedEffects!.filter((e) => e.on === 'onDeath').map((e) => e.params!.attack)).toEqual([11]);
    expect(shardNumber('shard_stone', 7)).toBe(20);
  });
  it('Surge: +4/+4 for each Shard bought, itself included', () => {
    let n = { ...run([], core(), []), tier: 4 } as RunState;
    for (const id of ['shard_ember', 'shard_battle', 'shard_surge']) n = buy(n, id);
    expect(stats(n, 'core')).toEqual([12, 18]);
  });
  it('Pulse, Battle and the eight Awakenings\' own', () => {
    const go = (id: string, tier = 4): RunState => { const s = { ...run([bag('a')], core(), [bag('b')]), tier } as RunState; const prev = stampVaultkeeper(s); try { addShard(s, id); } finally { restoreVaultkeeper(prev); } return s; };
    expect(at(go('shard_pulse'), 'core').core!.pulse).toBe(6);
    expect(at(go('shard_battle'), 'core').keywords).toContain('RL');
    expect([stats(go('shard_mirror'), 'a'), stats(go('shard_mirror'), 'b')]).toEqual([[5, 5], [5, 5]]);
    expect(stats(go('shard_giant'), 'core')).toEqual([20, 26]);
    for (const t of [4, 5, 6]) expect(shardNumber('shard_giant', t), `Giant costs two Stones, Tier ${t}`).toBe(2 * shardNumber('shard_stone', t));
    expect([1, 2, 3, 4, 5, 6].map((t) => shardNumber('shard_pulse', t))).toEqual([1, 2, 3, 5, 7, 9]);
    expect(ALE_IDS).toContain(go('shard_frothing').hand[0]!.cardId);
    expect(CARD_INDEX[go('shard_spellbound').hand[0]!.cardId]!.spell).toBe(true);
    const shopped = go('shard_hungry'), rubied = go('shard_tampered');
    expect(JSON.stringify(shopped)).not.toBe(JSON.stringify(go('shard_pulse'))); expect(rubied.rubyBonus ?? rubied).toBeTruthy();
    const twin = go('shard_twin');
    expect(twin.questOffer).toHaveLength(3); expect(twin.questOffer!.every((o) => o.startsWith('shard:') && o !== 'shard:shard_twin')).toBe(true);
    const took = reduce(twin, { type: 'buyQuest', index: 0 });
    expect(at(took, 'core').core!.shards[twin.questOffer![0]!.slice(6)]).toBe(1); expect(at(took, 'core').core!.bought).toBe(0);
  });
  it('Hungry: what it gives the Shop is recorded as leaving the Core, so the Shop plays the purple mist (R-SHOP-STIR-01)', () => {
    const s = { ...run([], core(), []), tier: 4, shop: [{ uid: 'o', cardId: 'pup' }, { uid: 'p', cardId: 'pup' }], shopStirFx: [], shopStirFxSeq: 0 } as unknown as RunState;
    addShard(s, 'shard_hungry');
    const n = shardNumber('shard_hungry', 4);
    expect(s.shopStirFx).toEqual([{ kind: 'minion', sourceUid: 'core', cardId: 'shard_hungry', all: true, hits: [{ uid: 'o', attack: n, health: n }, { uid: 'p', attack: n, health: n }] }]);
    expect(s.shopStirFxSeq).toBe(1);
  });
  it('Resonant: Rise for an Echo minion or Flurry for a Rally one, never a keyword it has', () => {
    const s = run([body('p', 'pack')], core(), [bag('b')]);
    addShard(s, 'shard_resonant');
    expect(at(s, 'p').keywords).toContain('R'); expect(at(s, 'b').keywords).toEqual(bag('b').keywords);
    const had = JSON.stringify(s.board.map((c) => c.keywords)); addShard(s, 'shard_resonant');
    expect(JSON.stringify(s.board.map((c) => c.keywords))).toBe(had);
  });
  it('a Core saved before Shards had fixed numbers plays on', () => {
    const c = core({ shards: { shard_stone: 2 } }); delete (c.core as Partial<CoreState>).given; delete (c.core as Partial<CoreState>).bought;
    expect(at(buy(run([], c, []), 'shard_stone'), 'core').core).toMatchObject({ given: { shard_stone: 3 }, bought: 3 });
  });
  it('a Shard that took a minion\'s place in a full Shop brings one back when bought', () => {
    let s = { ...run([], core(), []), tier: 6 } as RunState;
    for (let i = 0; i < 40 && !s.shop.some((o) => o.shardFor); i++) s = reduce({ ...s, embers: 99 }, { type: 'roll' });
    const shard = s.shop.find((o) => o.shardFor)!;
    const minions = (x: RunState): number => x.shop.filter((o) => !CARD_INDEX[o.cardId]!.spell).length;
    expect(minions(s)).toBe(5);
    expect(minions(reduce({ ...s, embers: 99 }, { type: 'buy', uid: shard.uid }))).toBe(6);
  });
});

describe('Awakenings', () => {
  const woke = (id: string, left: BoardCard[], right: BoardCard[], over: Partial<RunState> = {}, pulse = 3): RunState => run(left, core({ pulse, awake: [id] }), right, over);
  it('the 6th Shard offers 3 of the 9, once', () => {
    const five = run([], core({ shards: { shard_pulse: 5 } }), []);
    const n = buy(five, 'shard_stone');
    expect(n.questOffer).toHaveLength(3);
    const p = reduce(n, { type: 'buyQuest', index: 0 });
    expect(at(p, 'core').core!.awake).toEqual([n.questOffer![0]!.slice(5)]);
    expect(buy(p, 'shard_stone').questOffer).toBeUndefined();
    expect(CORE_AWAKENINGS).toHaveLength(9);
  });
  it('Boundless Shard: both an Echo and a Rally, +2/+2 until Tier 4, then +3, +4 and +5 (R-CORE-BOUNDLESS-01)', () => {
    expect([1, 2, 3, 4, 5, 6].map((t) => shardNumber('shard_boundless', t))).toEqual([2, 2, 2, 3, 4, 5]);
    let s = woke('boundless', [bag('a')], []);
    for (const id of ['shard_ember', 'shard_boundless']) s = buy({ ...s, tier: 5 } as RunState, id);
    const c = at(s, 'core'), by = (on: string): unknown => c.grantedEffects!.find((e) => e.on === on)?.params;
    expect(by('onDeath')).toMatchObject({ attack: 12, health: 12, reach: true });
    expect(by('onAttack')).toMatchObject({ attack: 4, health: 4, reach: true });
    expect(c.keywords).toContain('RL');
  });
  it('Boundless: a minion summoned later gets the Echo and every Rally so far; without the Awakening it gets nothing (R-CORE-BOUNDLESS-01)', () => {
    const late = (awake: string[], health: number): { rallies: number; echoes: number; got: number[] } => {
      const s = run([], core({ awake, shards: { shard_boundless: 1 }, given: { shard_boundless: 4 } }, { attack: 2, health, keywords: ['T'] }), [body('p', 'pack', { attack: 1, health: health * 5 }), bag('z', { health: 2000 })]);
      const { events } = fight(s, foes(1, 15, 5000)).s.lastCombat!;
      const died = events.findIndex((e) => e.type === 'death' && e.target === 'm0'), first = events.findIndex((e) => e.type === 'summon' && e.side === 'player');
      expect(first).toBeGreaterThan(died);
      const pups = events.flatMap((e) => (e.type === 'summon' && e.side === 'player' ? [e.minion.uid] : []));
      const mine = (e: (typeof events)[number]): boolean => e.type === 'buff' && e.source === 'm0' && e.attack === 4 && e.health === 4;
      const wall = events.filter((e, i) => i <= first && mine(e) && (e as { target: string }).target === 'm2').length;
      return { rallies: wall - 1, echoes: 1, got: pups.map((u) => events.filter((e) => mine(e) && (e as { target: string }).target === u).length) };
    };
    const one = late(['boundless'], 9), more = late(['boundless'], 60), none = late([], 9);
    expect(one.got).toEqual([one.rallies + one.echoes, one.rallies + one.echoes]);
    expect(more.rallies, 'Rallies add up').toBeGreaterThan(one.rallies);
    expect(more.got).toEqual([more.rallies + 1, more.rallies + 1]);
    expect(none.got).toEqual([0, 0]);
  });
  it('Tampered: left buffs your minions, right gets a Ruby', () => {
    const s = woke('tampered', [bag('a')], [body('b', 'pup')], { hand: [bag('h')] }); // two of a kind: three would combine
    expect(stats(reduce(s, { type: 'play', uid: 'h', toIndex: 0 }), 'a')).toEqual([4, 4]);
    const r = reduce(s, { type: 'play', uid: 'h', toIndex: 3 });
    expect(stats(r, 'a')).toEqual([1, 1]);
    expect(r.hand.filter((c) => CARD_INDEX[c.cardId]?.ruby)).toHaveLength(1);
  });
  it('Mirror: a Shop gain on one side lands on the other once, and never bounces back', () => {
    const s = woke('mirror', [bag('a')], [bag('b')], {}, 3);
    applyEndOfTurn(s);
    expect([stats(s, 'a'), stats(s, 'b')]).toEqual([[4, 4], [4, 4]]);
  });
  it('Twin Shard: one Discover, and the Shard you pick is added twice (R-CORE-TWIN-01)', () => {
    const s = buy(woke('twin', [], []), 'shard_twin');
    expect(at(s, 'core').core).toMatchObject({ bought: 1, shards: { shard_twin: 1 } });
    expect(s.questOffer).toHaveLength(3); expect(s.heroOffers ?? []).toHaveLength(0);
    const id = s.questOffer![0]!.slice(6), took = reduce(s, { type: 'buyQuest', index: 0 }), c = at(took, 'core').core!;
    expect(c.shards).toEqual({ shard_twin: 1, [id]: 2 }); expect(c.bought).toBe(1); expect(took.questOffer).toBeUndefined();
  });
  it('Twin: a bought Shard is added twice, and counts as one bought', () => expect(at(buy(woke('twin', [], []), 'shard_pulse'), 'core').core).toMatchObject({ pulse: 5, bought: 1, shards: { shard_pulse: 2 }, given: { shard_pulse: 2 } }));
  it('Hungry: the 3rd sale Consumes a Shop minion', () => {
    let s = woke('hungry', [bag('a'), bag('b'), bag('c')], [], { shop: [{ uid: 'o', cardId: 'pup' }] as RunState['shop'] });
    for (const u of ['a', 'b']) s = reduce(s, { type: 'sell', uid: u });
    expect(s.shop).toHaveLength(1);
    s = reduce(s, { type: 'sell', uid: 'c' });
    expect(s.shop).toHaveLength(0);
    expect(at(s, 'core').attack).toBeGreaterThan(0);
  });
  it('Frothing: 10 Gold spent makes an Ale, and casting one triggers the Core\'s End of Turn', () => {
    let s = woke('frothing', [bag('a')], [bag('b')]);
    for (let i = 0; i < 10; i++) s = reduce({ ...s, embers: 20 }, { type: 'roll' });
    expect(s.hand.map((c) => ALE_IDS.includes(c.cardId))).toEqual([true]);
    const ale = ALE_IDS.find((id) => !CARD_INDEX[id]!.target && !CARD_INDEX[id]!.chooseOne)!;
    const f = woke('frothing', [bag('a')], [], { hand: [body('x', ale)] }), plain = run([bag('a')], core({ pulse: 3 }), [], { hand: [body('x', ale)] });
    const gain = (r: RunState): number => at(reduce(r, { type: 'play', uid: 'x' }), 'a').attack;
    expect(gain(f) - gain(plain)).toBe(3);
  });
  it('Spellbound: every 2nd Shop spell, and the count carries over turns', () => {
    let b = woke('spellbound', [bag('a')], [], { hand: ['w', 'x', 'y', 'z'].map((u) => body(u, 'emberpouch')) });
    const got = ['w', 'x', 'y'].map((u) => { b = reduce(b, { type: 'play', uid: u }); return at(b, 'a').attack; });
    expect(got).toEqual([1, 4, 4]);
    expect(at(b, 'core').core!.cast).toBe(1);
  });
  it('Giant: at the start of the fight', () => {
    const hp = (awake: string): number[] => {
      const f = fight(run([bag('a', { attack: 5, health: 900 })], core({ awake: [awake] }, { attack: 40, health: 70 }), [bag('b', { attack: 80, health: 600 })]), foes(1, 0, 100000));
      const gain = (uid: string): number[] => f.events.filter((e) => e.type === 'buff' && (e as { target?: string }).target === (uid === 'a' ? 'm0' : 'm2')).slice(0, 1).flatMap((e) => [(e as { attack?: number }).attack ?? 0, (e as { health?: number }).health ?? 0]);
      return [...gain('a'), ...gain('b')];
    };
    expect(hp('giant')).toEqual([40, 70, 40, 70]);
  });
  it('Resonant: an extra Echo from a neighbour', () => {
    const pups = (awake: string[]): number => fight(run([body('p', 'pack', { attack: 1, health: 1, keywords: ['T'] })], core({ awake }, { health: 9000 }), []), foes(1, 100, 100000)).events.filter((e) => e.type === 'summon' && e.side === 'player').length;
    expect(pups(['resonant'])).toBe(pups([]) * 2);
  });
});

describe('what the Shop is told to show (R-FX-CORE-GIFTS-01)', () => {
  const told = (s: RunState): string[] => s.recruitBuffFx.filter((r) => r.sourceCardId === 'nexuscore').map((r) => `${r.core?.gift}${r.core?.shard ? ' shard' : ''} ${r.targetUid} ${r.attack}/${r.health}`);
  const woke = (id: string, shards: Record<string, number> = {}): BoardCard => core({ awake: [id], shards, given: shards });
  it('a Mirror Shard is one gift to both neighbours, shown once it is in; the Mirror Core\'s copies are their own', () => {
    const plain = buy(run([bag('a')], core(), [bag('b')], { tier: 1 }), 'shard_mirror'), n = shardNumber('shard_mirror', 1);
    expect(told(plain)).toEqual([`glass shard a ${n}/${n}`, `glass shard b ${n}/${n}`]);
    const both = told(buy(run([bag('a')], woke('mirror'), [bag('b')], { tier: 1 }), 'shard_mirror'));
    expect(both.filter((r) => r.startsWith('mirror shard')).length).toBe(2);
    expect(both.filter((r) => r.startsWith('glass shard')).length).toBe(2);
  });
  it('a gain beside the Mirror Core is told once from its giver and once from the glass, never at End of Turn', () => {
    const s = run([bag('a')], woke('mirror'), [bag('b')], { hand: [body('g', 'growth', {})] });
    const after = reduce(s, { type: 'play', uid: 'g', targetUid: 'a' }); // Growth: +1/+1 to every minion, so each side gains and is copied once
    expect([stats(after, 'a'), stats(after, 'b')]).toEqual([[3, 3], [3, 3]]);
    expect(told(after).sort()).toEqual(['mirror a 1/1', 'mirror b 1/1']);
    expect(after.recruitBuffFx.filter((r) => r.sourceCardId !== 'nexuscore' && r.targetUid === 'a').map((r) => r.attack)).toEqual([1]);
    const eot = run([bag('a')], woke('mirror'), [bag('b')]);
    applyEndOfTurn(eot);
    expect(told(eot).some((r) => r.startsWith('mirror'))).toBe(false);
  });
  it('Time waits for the Shard; its Echo says so when the Core is destroyed', () => {
    const s = { ...pickedRun('nexus', 'time'), phase: 'recruit', embers: 20, hand: [], shop: [], tier: 1 } as unknown as RunState;
    const c = core(); s.board = [bag('a'), c, bag('b')]; compileCore(s, c);
    expect(told(buy(s, 'shard_stone'))).toEqual(['wave shard a 1/0', 'wave shard b 0/1']);
    const dead = run([bag('a')], core({ shards: { shard_ember: 1 }, given: { shard_ember: 4 } }), [bag('b')]);
    const prev = stampVaultkeeper(dead); try { destroyMinionInShop({ state: dead, collector: NOOP_COLLECTOR } as never, at(dead, 'core')); } finally { restoreVaultkeeper(prev); }
    expect(told(dead)).toEqual(['echo a 4/4', 'echo b 4/4']);
  });
});

describe('in the Shop too', () => {
  it('Resonant repeats the Echo of a destroyed neighbour', () => {
    const go = (awake: string[], uid: string): RunState => {
      const s = run([body('p', 'pack', { attack: 4, health: 5 })], core({ awake }), [bag('b')]);
      const prev = stampVaultkeeper(s);
      try { destroyMinionInShop({ state: s, collector: NOOP_COLLECTOR } as never, at(s, uid)); } finally { restoreVaultkeeper(prev); }
      return s;
    };
    expect(go([], 'p').board.filter((c) => c.cardId === 'pup')).toHaveLength(2);
    expect(go(['resonant'], 'p').board.filter((c) => c.cardId === 'pup')).toHaveLength(4);
  });
});

describe('The Shard Weaver\'s Ancients', () => {
  const hers = (id: AncientId, left: BoardCard[], right: BoardCard[]): RunState => ({ ...pickedRun('nexus', id), questOffer: undefined, hand: [], shop: [], embers: 20, nexus: { wave: 1, offered: 0 }, board: [...left, core({ pulse: 2, shards: { shard_ember: 1 }, given: { shard_ember: 2 } }), ...right] } as RunState);
  it('all six print their rule', () => { for (const id of ANCIENT_IDS) expect(heroPowerText(pickedRun('nexus', id))).not.toMatch(/—|--|\{/); });
  it('War: Ward, and it attacks with its neighbours; Death: Rebirth. Each once, so a spell can take it off', () => {
    for (const [id, k] of [['war', 'DS'], ['death', 'RB']] as const) {
      const w = reduce(hers(id, [], []), { type: 'roll' });
      expect(at(w, 'core').keywords, id).toContain(k);
      at(w, 'core').keywords = at(w, 'core').keywords.filter((x) => x !== k);
      expect(at(reduce(w, { type: 'roll' }), 'core').keywords, id).not.toContain(k);
    }
    expect(at(reduce(hers('war', [], []), { type: 'roll' }), 'core').core!.shards.shard_battle).toBeUndefined();
  });
  it('Time: its End of Turn on every Shard bought; Bonds: all your minions get all of it; Fortune: Shards are free', () => {
    expect(stats(buy(hers('time', [bag('a')], []), 'shard_stone'), 'a')).toEqual([3, 1]);
    const b = hers('bonds', [bag('a'), bag('b')], []); applyEndOfTurn(b);
    expect([stats(b, 'a'), stats(b, 'b'), stats(b, 'core')]).toEqual([[3, 3], [3, 3], [2, 8]]);
    expect(buy(hers('fortune', [], []), 'shard_ember').embers).toBe(20);
    expect(buy({ ...hers('fortune', [], []), embers: 0 } as RunState, 'shard_ember')).toMatchObject({ embers: 0, shop: [] });
  });
  it('Genesis: half the minions you buy leave a Shard behind', () => {
    let s = hers('genesis', [], []), n = 0;
    for (let i = 0; i < 200; i++) { s = buy({ ...s, embers: 20, hand: [] } as RunState, 'sandbag'); n += s.shop.filter((o) => o.cardId.startsWith('shard_')).length; }
    expect(n).toBeGreaterThan(75); expect(n).toBeLessThan(125);
  });
});

describe('the DEV buttons (devCoreAwaken)', () => {
  it('awakens into the named one from any Core, again and again, with six Shards in it', () => {
    let s = run([], core({}, { health: 2 }), []);
    for (const a of CORE_AWAKENINGS) {
      s = reduce(s, { type: 'devCoreAwaken', awakening: a.id });
      expect(at(s, 'core').core!.awake, a.id).toEqual([a.id]);
      expect(Object.values(at(s, 'core').core!.shards).reduce((x, y) => x + y, 0)).toBe(6);
      expect(s.questOffer ?? null, 'no second offer').toBeNull();
    }
    expect(reduce(s, { type: 'devCoreAwaken', awakening: 'nope' })).toBe(s);
  });
  it('with none named it makes the choice of 3 again, and the pick works', () => {
    let s = reduce(run([], core({ awake: ['giant'], shards: { shard_pulse: 6 } }), []), { type: 'devCoreAwaken' });
    expect(s.questOffer).toHaveLength(3);
    s = reduce(s, { type: 'buyQuest', index: 0 });
    expect(at(s, 'core').core!.awake).toHaveLength(1);
  });
});
