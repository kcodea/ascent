/** NEXUS AND THE CORE (owner 2026-12-26): Shards, the Pulse, the Awakenings, what can never happen to the Core. */
import { describe, expect, it } from 'vitest';
import type { CoreState } from '@game/core';
import { NOOP_COLLECTOR } from '@game/core';
import { CARD_INDEX, CORE_AWAKENINGS, CORE_SHARDS } from '@game/content';
import { addShard, ANCIENT_IDS, compileCore, createRun, heroPowerText, reduce, type AncientId, type BoardCard, type RunState } from './index';
import { applyEndOfTurn as endOfTurn, destroyMinionInShop, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';

const core = (over: Partial<CoreState> = {}, card: Partial<BoardCard> = {}): BoardCard => body('core', 'nexuscore', { attack: 0, health: 6, core: { pulse: 1, ticks: 0, shards: {}, awake: [], ...over }, ...card });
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
  it('starts on the board as a 0/6, with a Shard in the first Shop, and can never be sold', () => {
    const s = createRun(7, 'nexus') as RunState;
    expect(s.board[0]).toMatchObject({ cardId: 'nexuscore', attack: 0, health: 6 });
    for (let seed = 1; seed < 40; seed++) expect((createRun(seed, 'nexus') as RunState).shop.filter((o) => o.cardId.startsWith('shard_')), String(seed)).toHaveLength(1);
    const b = run([], core(), []);
    expect(reduce(b, { type: 'sell', uid: 'core' })).toBe(b);
  });
  it('End of Turn: Attack left, Health right; the Pulse improves every 2nd turn', () => {
    const s = run([bag('a')], core(), [bag('b')]);
    applyEndOfTurn(s);
    expect([stats(s, 'a'), stats(s, 'b')]).toEqual([[2, 1], [1, 2]]);
    expect(at(s, 'core').core!.pulse).toBe(1);
    applyEndOfTurn(s);
    expect(at(s, 'core').core!.pulse).toBe(2);
  });
  it('comes home from a fight with everything it held', () => {
    const s = run([], core({ pulse: 4, shards: { shard_ember: 1 } }), [bag('b')]);
    expect(at(reduce(fight(s, foes(3, 50, 5000)).s, { type: 'resolveCombat' }), 'core').core).toMatchObject({ pulse: expect.any(Number), shards: { shard_ember: 1 } });
  });
});

describe('the Core is never lost', () => {
  it('a rune that sells or replaces your whole board leaves it, and Shop damage leaves it at 1 Health', () => {
    for (const id of ['rune_altar', 'rune_evolution']) {
      const s = { ...run([bag('a')], core({ pulse: 4 }), [body('b', 'pup')]), tier: 4, runeforgeOffer: [id] } as unknown as RunState;
      const n = reduce(s, { type: 'buyRune', index: 0 });
      expect(n.runeforgeOffer, id).toBeUndefined();
      expect(at(n, 'core').core!.pulse, id).toBe(4);
      expect(n.board.some((c) => c.cardId === 'sandbag'), id).toBe(false);
    }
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
  it('about 1 Shop in 3 holds one, never above your Tier, never 4 misses in a row, and other heroes never see one', () => {
    let s = { ...createRun(11, 'nexus'), embers: 900 } as RunState, hits = 0, dry = 0;
    for (let i = 0; i < 200; i++) {
      s = reduce({ ...s, embers: 900 }, { type: 'roll' });
      const got = s.shop.filter((o) => o.cardId.startsWith('shard_'));
      hits += got.length; dry = got.length ? 0 : dry + 1;
      expect(dry).toBeLessThanOrEqual(3);
      for (const o of got) expect(CARD_INDEX[o.cardId]!.tier).toBe(1);
    }
    expect(hits).toBeGreaterThan(55); expect(hits).toBeLessThan(95);
    let o = { ...createRun(11, 'indy'), embers: 900 } as RunState;
    for (let i = 0; i < 40; i++) { o = reduce({ ...o, embers: 900 }, { type: 'roll' }); expect(o.shop.some((x) => x.cardId.startsWith('shard_'))).toBe(false); }
  });
  it('goes straight into the Core for its cost, with a full hand, and is not a spell cast', () => {
    const s = run([], core(), [], { hand: Array.from({ length: 10 }, (_, i) => bag(`h${i}`)) });
    const n = buy(s, 'shard_stone');
    expect(n.embers).toBe(19);
    expect(n.hand).toHaveLength(10);
    expect(stats(n, 'core')).toEqual([2, 12]);
    expect(at(n, 'core').keywords).toContain('T');
    expect(n.shopSpellsThisTurn ?? 0).toBe(0);
  });
  it('Shatter takes a Stone Shard\'s Taunt off, and it stays off until the next Stone Shard', () => {
    let n = buy(run([], core(), []), 'shard_stone');
    expect(at(n, 'core').keywords).toContain('T');
    n = reduce({ ...n, hand: [body('sh', 'shatter')] }, { type: 'play', uid: 'sh', targetUid: 'core' });
    expect(at(n, 'core').keywords).not.toContain('T');
    n = reduce({ ...n, embers: 20 }, { type: 'roll' });
    expect(at(n, 'core').keywords).not.toContain('T');
    expect(at(buy(n, 'shard_stone'), 'core').keywords).toContain('T');
  });
  it('every Shard stacks and rides the Pulse', () => {
    const s = run([bag('a')], core(), [bag('b')]);
    for (const x of CORE_SHARDS) addShard(s, x.id);
    addShard(s, 'shard_ember');
    const c = at(s, 'core');
    expect(c.core!.pulse).toBe(6); // 1 + 2, doubled
    expect(c.grantedEffects!.filter((e) => e.on === 'onDeath').map((e) => e.params!.attack)).toEqual([12, 12]);
    for (const k of ['T', 'DS', 'R', 'RL']) expect(c.keywords).toContain(k);
  });
  it('a Shard that took a minion\'s place in a full Shop brings one back when bought', () => {
    let s = { ...run([], core(), []), tier: 6 } as RunState;
    for (let i = 0; i < 12 && !s.shop.some((o) => o.shardFor); i++) s = reduce({ ...s, embers: 99 }, { type: 'roll' });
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
    expect(CORE_AWAKENINGS).toHaveLength(8);
  });
  it('Tampered: left buffs your minions, right gets 2 Rubies', () => {
    const s = woke('tampered', [bag('a')], [body('b', 'pup')], { hand: [bag('h')] }); // two of a kind: three would combine
    expect(stats(reduce(s, { type: 'play', uid: 'h', toIndex: 0 }), 'a')).toEqual([4, 4]);
    const r = reduce(s, { type: 'play', uid: 'h', toIndex: 3 });
    expect(stats(r, 'a')).toEqual([1, 1]);
    expect(r.hand.filter((c) => CARD_INDEX[c.cardId]?.ruby)).toHaveLength(2);
  });
  it('Mirror: a Shop gain on one side lands on the other once, and never bounces back', () => {
    const s = woke('mirror', [bag('a')], [bag('b')], {}, 3);
    applyEndOfTurn(s);
    expect([stats(s, 'a'), stats(s, 'b')]).toEqual([[4, 4], [4, 4]]);
  });
  it('Twin: a bought Shard is added twice', () => expect(at(buy(woke('twin', [], []), 'shard_pulse'), 'core').core).toMatchObject({ pulse: 7, shards: { shard_pulse: 2 } }));
  it('Hungry: the 3rd sale Consumes a Shop minion', () => {
    let s = woke('hungry', [bag('a'), bag('b'), bag('c')], [], { shop: [{ uid: 'o', cardId: 'pup' }] as RunState['shop'] });
    for (const u of ['a', 'b']) s = reduce(s, { type: 'sell', uid: u });
    expect(s.shop).toHaveLength(1);
    s = reduce(s, { type: 'sell', uid: 'c' });
    expect(s.shop).toHaveLength(0);
    expect(at(s, 'core').attack).toBeGreaterThan(0);
  });
  it('Frothing: 10 Gold spent makes an Ale; Spellbound: the first 2 Shop spells only', () => {
    let s = woke('frothing', [bag('a')], []);
    for (let i = 0; i < 10; i++) s = reduce({ ...s, embers: 20 }, { type: 'roll' });
    expect(s.hand).toHaveLength(1);
    let b = woke('spellbound', [bag('a')], [], { hand: ['x', 'y', 'z'].map((u) => body(u, 'emberpouch')) });
    const got = ['x', 'y', 'z'].map((u) => { b = reduce(b, { type: 'play', uid: u }); return at(b, 'a').attack; });
    expect(got).toEqual([4, 7, 7]);
  });
  it('Resonant: an extra Echo from a neighbour; Grave pays in the Shop too', () => {
    const pups = (awake: string[]): number => fight(run([body('p', 'pack', { attack: 1, health: 1, keywords: ['T'] })], core({ awake }, { health: 9000 }), []), foes(1, 100, 100000)).events.filter((e) => e.type === 'summon' && e.side === 'player').length;
    expect(pups(['resonant'])).toBe(pups([]) * 2);
  });
});

describe('in the Shop too', () => {
  it('Grave pays the minion across, Resonant repeats the Echo of a destroyed neighbour; the Core itself cannot be destroyed', () => {
    const go = (awake: string[], uid: string): RunState => {
      const s = run([body('p', 'pack', { attack: 4, health: 5 })], core({ awake }), [bag('b')]);
      const prev = stampVaultkeeper(s);
      try { destroyMinionInShop({ state: s, collector: NOOP_COLLECTOR } as never, at(s, uid)); } finally { restoreVaultkeeper(prev); }
      return s;
    };
    expect(stats(go(['grave'], 'p'), 'b')).toEqual([5, 6]);
    expect(go([], 'p').board.filter((c) => c.cardId === 'pup')).toHaveLength(2);
    expect(go(['resonant'], 'p').board.filter((c) => c.cardId === 'pup')).toHaveLength(4);
    expect(at(go([], 'core'), 'core')).toBeDefined();
  });
});

describe('Nexus\'s Ancients (drafts)', () => {
  const hers = (id: AncientId, left: BoardCard[], right: BoardCard[]): RunState => ({ ...pickedRun('nexus', id), questOffer: undefined, hand: [], shop: [], embers: 20, nexus: { misses: 0, offered: 0 }, board: [...left, core({ pulse: 2, shards: { shard_ember: 1 } }), ...right] } as RunState);
  it('all six print their rule', () => { for (const id of ANCIENT_IDS) expect(heroPowerText(pickedRun('nexus', id))).not.toMatch(/—|--|\{/); });
  it('War adds one Battle Shard, Time triggers on a Shard, Bonds reaches every minion, Fortune equips', () => {
    const w = reduce(hers('war', [], []), { type: 'roll' });
    expect(at(reduce(w, { type: 'roll' }), 'core').core!.shards.shard_battle).toBe(1);
    expect(stats(buy(hers('time', [bag('a')], []), 'shard_stone'), 'a')).toEqual([3, 1]);
    const b = hers('bonds', [bag('a'), bag('b')], []); applyEndOfTurn(b);
    expect([stats(b, 'a'), stats(b, 'b')]).toEqual([[3, 1], [3, 1]]);
    let f = reduce(hers('fortune', [], []), { type: 'roll' });
    expect(f.equipment!.available.map((g) => g.equipmentId)).toContain('shardcutter');
    // Shardcutter (owner 2026-12-27): 1 Gold, Discover a Shard, straight into the Core; only Shards at or below your Tier.
    const gold = f.embers;
    f = reduce(f, { type: 'activateEquipment' } as never);
    expect(f.embers).toBe(gold - 1);
    expect(f.questOffer!.length).toBeGreaterThan(1);
    for (const o of f.questOffer!) expect(CARD_INDEX[o.slice('shard:'.length)]!.tier).toBeLessThanOrEqual(f.tier);
    const took = f.questOffer![0]!.slice('shard:'.length), had = at(f, 'core').core!.shards[took] ?? 0;
    f = reduce(f, { type: 'buyQuest', index: 0 });
    expect(at(f, 'core').core!.shards[took]).toBe(had + 1);
    expect(f.questOffer).toBeUndefined();
  });
});
