/** THE SHARD WEAVER'S OWN SHOP SPELLS (owner 2026-12-31, R-CORE-SPELLS-01): Shardfall and Matching Cut. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, CORE_SPELL_IDS, CORE_SPELLS, matchingCutText, SETS } from '@game/content';
import { isShopPoolSpell } from '@game/core';
import { body, fight, foes } from './ancientProcs.testkit';
import { compileCore, createRun, reduce, type BoardCard, type RunState, type ShopCard } from './index';
import { rollShop } from './shop';
import { isShardId } from './nexusOffer';

const core = (last?: string, awake: string[] = []): BoardCard => body('core', 'nexuscore', { attack: 0, health: 60, core: { pulse: 1, shards: {}, given: {}, bought: last ? 1 : 0, awake, ...(last ? { last } : {}) } });
const run = (tier: number, last?: string, over: Partial<RunState> = {}, seed = 7): RunState => {
  const s = { ...createRun(seed, 'nexus'), phase: 'recruit', tier, embers: 20, hand: [], shop: [], spell: null, board: [core(last)], ...over } as RunState;
  if (s.board[0]!.core) compileCore(s, s.board[0]!);
  return s;
};
const held = (id: string): BoardCard => ({ uid: 'sp', cardId: id, tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false });
const cast = (s: RunState, id: string): RunState => reduce({ ...s, hand: [held(id)] }, { type: 'play', uid: 'sp' });
const bag = (n: number): ShopCard[] => Array.from({ length: n }, (_, i) => ({ uid: `m${i}`, cardId: 'sandbag' }));
const shards = (s: RunState): string[] => s.shop.map((o) => o.cardId).filter(isShardId);

describe('Shardfall', () => {
  it('Tier 5, 2 Gold: the row becomes 4 different Shards, at every seed; the spell slot stays', () => {
    expect(CARD_INDEX.sp_shardfall).toMatchObject({ tier: 5, cost: 2, spell: true });
    for (let seed = 1; seed < 30; seed++) {
      const n = cast(run(5, undefined, { shop: bag(5), spell: { uid: 'x', cardId: 'growth' } }, seed), 'sp_shardfall');
      expect(n.shop).toHaveLength(4);
      expect(new Set(shards(n)).size, String(seed)).toBe(4);
      expect(n.spell!.cardId).toBe('growth');
      expect(n.hand).toHaveLength(0);
    }
  });
  it('is a refresh: the minions go back to the pool, a kept offer stays, and it counts as a Shop spell', () => {
    const s = run(5);
    rollShop(s);
    const all = { ...s.pool }, out = s.shop.filter((o) => !isShardId(o.cardId));
    const n = cast(s, 'sp_shardfall');
    for (const o of out) expect(n.pool[o.cardId]).toBeGreaterThan(all[o.cardId]!);
    expect([n.shopSpellsThisTurn, n.lastSpellCastId]).toEqual([1, 'sp_shardfall']);
    const k = cast(run(5, undefined, { shop: [{ ...bag(1)[0]!, kept: true }, { uid: 'z', cardId: 'sandbag' }] }), 'sp_shardfall');
    expect(k.shop.map((o) => o.uid)).toContain('m0');
    expect(shards(k)).toHaveLength(4);
  });
});

describe('Matching Cut', () => {
  it('Tier 3, 1 Gold: 2 copies of the last Shard BOUGHT join the row', () => {
    expect(CARD_INDEX.sp_matchingcut).toMatchObject({ tier: 3, cost: 1, spell: true });
    let s = run(3, 'shard_stone', { shop: [{ uid: 'o', cardId: 'shard_battle' }, ...bag(3)] });
    s = reduce(s, { type: 'buy', uid: 'o' });
    const n = cast(s, 'sp_matchingcut');
    expect(shards(n)).toEqual(['shard_battle', 'shard_battle']);
    expect(n.shop).toHaveLength(5);
  });
  it('in a full row each takes a minion\'s place from the right, never a kept or Gilded one, and buying it brings a minion back', () => {
    const shop = [...bag(4), { uid: 'g', cardId: 'sandbag', golden: true }, { uid: 'k', cardId: 'sandbag', kept: true }] as ShopCard[];
    const n = cast(run(6, 'shard_ember', { shop }), 'sp_matchingcut');
    expect(n.shop.map((o) => o.cardId === 'shard_ember' ? '*' : o.uid)).toEqual(['m0', 'm1', '*', '*', 'g', 'k']);
    const b = reduce(n, { type: 'buy', uid: n.shop[2]!.uid });
    expect(b.shop).toHaveLength(6);
    expect(shards(b)).toHaveLength(1);
  });
  it('its text names the Shard it adds', () => {
    expect(matchingCutText('sp_matchingcut', 'shard_battle')).toBe('Add 2 copies of the last **Shard** you bought to the Shop ({{Battle Shard}}).');
    expect(matchingCutText('sp_matchingcut', undefined)).toContain('none yet');
    expect(matchingCutText('growth', 'shard_battle')).toBeNull();
  });
});

describe('a cast that could do nothing keeps the card', () => {
  it('no Shard bought yet, or no Core', () => {
    expect(cast(run(3), 'sp_matchingcut').hand).toHaveLength(1);
    for (const id of CORE_SPELL_IDS) expect(cast(run(5, 'shard_stone', { board: [body('b', 'sandbag')] }), id).hand, id).toHaveLength(1);
  });
});

describe('who sees them, and how often', () => {
  const seen = (tier: number, last?: string, heroId = 'nexus', rolls = 1200): Record<string, number> => {
    const n: Record<string, number> = {};
    const s = heroId === 'nexus' ? run(tier, last) : ({ ...createRun(7, heroId), phase: 'recruit', tier } as RunState);
    for (let i = 0; i < rolls; i++) { rollShop(s); const id = s.spell?.cardId ?? ''; if (CORE_SPELL_IDS.has(id)) n[id] = (n[id] ?? 0) + 1; }
    return n;
  };
  it('about 1 refresh in 6 at her Shop, from their own Tier up; Matching Cut only once a Shard was bought', () => {
    expect(seen(2, 'shard_stone')).toEqual({});
    expect(seen(4)).toEqual({});
    const three = seen(3, 'shard_stone');
    expect(Object.keys(three)).toEqual(['sp_matchingcut']);
    expect(three.sp_matchingcut! / 1200).toBeGreaterThan(0.12);
    expect(three.sp_matchingcut! / 1200).toBeLessThan(0.21);
    const five = seen(5, 'shard_stone');
    expect((five.sp_matchingcut! + five.sp_shardfall!) / 1200).toBeGreaterThan(0.12);
    expect((five.sp_matchingcut! + five.sp_shardfall!) / 1200).toBeLessThan(0.21);
  });
  it('no other hero, and no set or random spell pool, ever holds one', () => {
    expect(seen(6, undefined, 'drakko')).toEqual({});
    for (const set of Object.values(SETS)) for (const c of CORE_SPELLS) expect(JSON.stringify(set).includes(c.id)).toBe(false);
    for (const c of CORE_SPELLS) expect(isShopPoolSpell(c, [])).toBe(true); // a Shop spell in every rule
  });
  it('the Core sold: hers leave the Shop with the Shards', () => {
    const s = run(5, 'shard_stone', { spell: { uid: 'x', cardId: 'sp_shardfall' }, shop: [{ uid: 'o', cardId: 'shard_stone' }, ...bag(1)] });
    const n = reduce(s, { type: 'sell', uid: 'core' });
    expect([n.spell, shards(n).length]).toEqual([null, 0]);
  });
});

describe('cast with no Shop open: the Shards are in the next turn\'s first Shop', () => {
  /** Runefire recasts the last spell of the turn at End of Turn; Sporebat's Echo casts it in the fight. */
  const ended = (id: string, over: Partial<RunState> = {}): RunState => fight(run(5, 'shard_battle', { board: [body('ra', 'd2_runefire'), core('shard_battle')], lastSpellCastId: id, ...over }), foes(5, 0, 1)).s;
  const fought = (id: string): RunState => fight(run(5, 'shard_battle', { board: [body('bat', 'sporebat', { attack: 1, health: 1 }), core('shard_battle')], lastSpellCastId: id }), foes(5, 50, 400)).s;
  const pays = (s: RunState): RunState => reduce({ ...s, resolve: 30 }, { type: 'resolveCombat' });
  it('Shardfall at End of Turn and in combat: 4 different Shards next turn, and nothing is owed after', () => {
    for (const s of [ended('sp_shardfall'), fought('sp_shardfall')]) {
      const n = pays(s);
      expect(n.phase).toBe('recruit');
      expect(new Set(shards(n)).size).toBe(4);
      expect(n.shop).toHaveLength(4);
      expect(n.nexus!.owed).toBeUndefined();
    }
  });
  it('Matching Cut: 2 copies on top of the turn\'s own Shard', () => {
    for (const s of [ended('sp_matchingcut'), fought('sp_matchingcut')]) {
      const n = pays(s);
      expect(shards(n)).toHaveLength(3);
      expect(shards(n).filter((id) => id === 'shard_battle').length).toBeGreaterThanOrEqual(2);
    }
  });
  it('a frozen Shop keeps its cards: Matching Cut adds to it, Shardfall waits for the next fresh one', () => {
    const cut = pays(ended('sp_matchingcut', { shop: bag(4), frozen: true }));
    expect(cut.shop.filter((o) => o.cardId === 'sandbag').length).toBeGreaterThanOrEqual(3);
    expect(shards(cut).length).toBe(3);
    const fall = pays(ended('sp_shardfall', { shop: bag(4), frozen: true }));
    expect(fall.shop.filter((o) => o.cardId === 'sandbag')).toHaveLength(4);
    expect(fall.nexus!.owed).toEqual(['sp_shardfall']);
  });
});
