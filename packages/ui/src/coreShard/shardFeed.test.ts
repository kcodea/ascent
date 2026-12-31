import { describe, expect, it } from 'vitest';
import { CORE_SHARDS, shardNumber } from '@game/content';
import { FireBuf } from '../felFire/fireMesh';
import { type CoreAt, drawFeed, FEED, feedPose, type Sheets } from './coreShardDraw';
import { CORE_CLIPS, feedMix } from './coreShardMix';
import { CRYSTAL_AT, shardsRaised } from './shardFeed';

const shop = (...ids: string[]): { uid: string; cardId: string }[] => ids.map((id, i) => ({ uid: `s${i}`, cardId: id }));

/** R-FX-SHARD-UP-01 */
describe('the Shop goes up a Tier', () => {
  it('the Shards for sale whose number it raised, at the new number the card prints', () => {
    const s = shop('k_pouchpincher', 'shard_stone', 'shard_pulse', 'shard_surge', 'shard_battle');
    expect(shardsRaised(s, s, 3, 4)).toEqual([{ uid: 's1', id: 'shard_stone', gain: '+10/+10' }, { uid: 's2', id: 'shard_pulse', gain: '+5' }, { uid: 's4', id: 'shard_battle', gain: '+7/+7' }]);
  });
  it('nothing for a Shard that kept its number, one that has only just arrived, or a Tier that did not go up', () => {
    const s = shop('shard_mirror', 'shard_twin', 'shard_frothing');
    expect(shardsRaised(s, s, 2, 3)).toEqual([]);
    expect(shardsRaised(s, s, 3, 4).map((u) => u.id)).toEqual(['shard_mirror']);
    const stone = shop('shard_stone');
    expect(shardsRaised([], stone, 3, 4)).toEqual([]);
    expect(shardsRaised(stone, stone, 4, 4)).toEqual([]);
    expect(shardsRaised(stone, stone, 4, 1)).toEqual([]);
    expect(shardsRaised(stone, stone, 6, 7)).toEqual([]); // a Tier 7 Shop reads as 6
  });
  it('every Shard that can grow has its crystal placed, and no other does', () => {
    expect(Object.keys(CRYSTAL_AT).sort()).toEqual(CORE_SHARDS.filter((d) => shardNumber(d.id, 6) > shardNumber(d.id, 1)).map((d) => d.id).sort());
  });
  it('the light fits its surfaces, leaves nothing behind, and the card comes to rest', () => {
    const o: Sheets = { under: new FireBuf(), back: new FireBuf(), over: new FireBuf(), gem: () => undefined }, at: CoreAt = { x: 700, y: 300, s: 1, taunt: false, arch: true };
    let most = 0;
    for (let t = 0; t <= FEED.end + 10; t += 10) {
      for (const b of [o.under, o.back, o.over]) b.reset();
      drawFeed(o, t, 'shard_stone', { x: 107, y: 133 }, at);
      for (const b of [o.under, o.back, o.over]) { most = Math.max(most, b.n); expect([...b.v.subarray(0, b.n * 20)].every(Number.isFinite), `${t}`).toBe(true); }
    }
    expect(most).toBeGreaterThan(100); expect(most).toBeLessThan(1400);
    expect(o.under.n + o.back.n + o.over.n).toBe(0);
    let was = feedPose(0).s; expect(was).toBe(1);
    for (let t = 8; t <= FEED.end; t += 8) { const { s } = feedPose(t); expect(Math.abs(s - was), `${t}`).toBeLessThan(0.02); was = s; }
    expect(was).toBeCloseTo(1, 4);
  });
  it('its sounds are loaded with the Core\'s, and it is quick', () => {
    for (const c of feedMix()) expect(CORE_CLIPS).toContain(c[1]);
    expect(FEED.hit).toBeLessThan(500);
  });
});
