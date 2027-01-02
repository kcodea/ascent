/** THE SHARD WEAVER's Shop row never holds more than six cards (R-SHOP-01; player report 2027-01-02: a frozen Tier 6 Shop came back with seven,
 *  eight with the spell slot). */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { SCROLL_DRAKE_ID, topUpTavern } from './shop';
import { createStarform } from './starform';
import { isShardId } from './nexusOffer';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const shards = (s: RunState): number => s.shop.filter((o) => isShardId(o.cardId)).length;
const minions = (s: RunState): number => s.shop.filter((o) => !CARD_INDEX[o.cardId]!.spell).length;
const start = (seed: number, tier: number): RunState => ({ ...createRun(seed, 'nexus'), tier, embers: 99 }) as RunState;
const roll = (s: RunState): RunState => reduce({ ...s, embers: 99 }, { type: 'roll' });
/** Freeze, fight, and come back to the Shop. */
const nextTurn = (s0: RunState): RunState => {
  let s = reduce(s0, { type: 'freeze' });
  expect(s.frozen).toBe(true);
  s = reduce(s, { type: 'faceOmen' });
  for (let i = 0; i < 6 && s.phase !== 'recruit'; i++) s = reduce(s, { type: s.phase === 'combat' ? 'resolveCombat' : 'settleCombat' });
  expect(s.phase).toBe('recruit');
  expect(s.wave).toBe(s0.wave + 1);
  return s;
};
const rolledWithShard = (seed: number, tier: number): RunState => {
  let s = roll(start(seed, tier));
  for (let i = 0; i < 40 && shards(s) === 0; i++) s = roll(s);
  expect(shards(s)).toBe(1);
  return s;
};

describe('a Shard in the Shop row', () => {
  it('a frozen Tier 6 Shop comes back with the same six cards', () => {
    for (const seed of SEEDS) {
      const before = rolledWithShard(seed, 6);
      expect(before.shop).toHaveLength(6);
      const after = nextTurn(before);
      expect(after.shop.map((o) => o.uid), `seed ${seed}`).toEqual(before.shop.map((o) => o.uid));
    }
  });
  it('a Shop frozen at Tier 5 and upgraded to 6 still holds six', () => {
    for (const seed of SEEDS) {
      const s = nextTurn({ ...rolledWithShard(seed, 5), tier: 6 } as RunState);
      expect([s.shop.length, shards(s)], `seed ${seed}`).toEqual([6, 1]);
    }
  });
  it('a frozen row still fills the places of the minions you bought', () => {
    const s = rolledWithShard(3, 6);
    s.shop = s.shop.filter((o, i) => i > 1 || isShardId(o.cardId));
    expect(s.shop).toHaveLength(4);
    const after = nextTurn(s);
    expect([after.shop.length, minions(after)]).toEqual([6, 5]);
  });
  it('a frozen Shardfall is filled up to six, not to six beside its four Shards', () => {
    const s = start(5, 6);
    s.shop = ['shard_stone', 'shard_pulse', 'shard_ember', 'shard_battle'].map((cardId, i) => ({ uid: `f${i}`, cardId }));
    topUpTavern(s);
    expect([s.shop.length, minions(s)]).toEqual([6, 2]);
  });
  it('below Tier 6 a frozen Shop keeps its Shard beside all its minions', () => {
    for (const [tier, slots] of [[1, 3], [3, 4], [5, 5]] as const) {
      const s = nextTurn(rolledWithShard(2, tier));
      expect([minions(s), shards(s)], `tier ${tier}`).toEqual([slots, 1]);
    }
  });
  it('beside a Scroll Drake spell or a Starform at Tier 6 it takes a minion\'s place too', () => {
    const drake = CARD_INDEX[SCROLL_DRAKE_ID]!;
    const body = { uid: 'dr', cardId: drake.id, tribe: drake.tribe, attack: 1, health: 1, keywords: [], golden: false } as BoardCard;
    for (const seed of SEEDS) {
      let a = start(seed, 6); a = { ...a, board: [...a.board, body] };
      const b = structuredClone(start(seed, 6)); b.shop = []; createStarform(b, { cardId: 'sandbag', name: 'x' });
      for (let s of [a, b]) for (let i = 0; i < 8; i++) { s = roll(s); expect(s.shop.length, `seed ${seed} roll ${i}`).toBe(6); }
    }
  });
});
