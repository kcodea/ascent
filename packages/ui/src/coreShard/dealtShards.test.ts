import { describe, expect, it } from 'vitest';
import { CORE_SHARDS, CORE_SPELLS } from '@game/content';
import { FireBuf } from '../felFire/fireMesh';
import { liveCardText } from '../instView';
import { type CoreAt, DEALT, drawDealt, type Sheets } from './coreShardDraw';
import { CORE_CLIPS, dealtMix } from './coreShardMix';

/** R-FX-CORE-SPELL-01 */
describe('Shardfall and Matching Cut deal their Shards in', () => {
  const o: Sheets = { under: new FireBuf(), back: new FireBuf(), over: new FireBuf(), gem: () => undefined }, at: CoreAt = { x: 700, y: 300, s: 1, taunt: false, arch: true };
  const last = DEALT.hit + 3 * DEALT.step;
  it('the light fits its surfaces for every Shard, from the Core or without it, and leaves nothing behind', () => {
    for (const { id } of CORE_SHARDS) for (const from of [null, { x: 700, y: 620 }]) {
      let most = 0;
      for (let t = 0; t <= last + DEALT.end; t += 20) {
        for (const b of [o.under, o.back, o.over]) b.reset();
        drawDealt(o, t, id, from, at, last);
        for (const b of [o.under, o.back, o.over]) { most = Math.max(most, b.n); expect([...b.v.subarray(0, b.n * 20)].every(Number.isFinite), `${id} ${t}`).toBe(true); }
      }
      expect(most, id).toBeGreaterThan(20); expect(most, id).toBeLessThan(1400);
      expect(o.under.n + o.back.n + o.over.n, id).toBe(0);
    }
  });
  it('is quick: the last of four has landed by 400 ms and the light is gone within a second', () => {
    expect(last).toBeLessThan(400);
    expect(last + DEALT.end - DEALT.hit).toBeLessThan(1000);
  });
  it("its sounds are loaded with the Core's", () => { for (const cut of [true, false]) for (const c of dealtMix(cut, 255)) expect(CORE_CLIPS).toContain(c[1]); });
  it('Matching Cut prints the Shard it adds right now, on every surface that reads the live text', () => {
    const text = (id: string, lastShard?: string): string => liveCardText(id, { lastShard, tier: 5, golden: false, spellBonus: 0, spellBonusH: 0 } as never).text;
    expect(text('sp_matchingcut', 'shard_surge')).toContain('({{Surge Shard}})');
    expect(text('sp_shardfall')).toBe(CORE_SPELLS.find((c) => c.id === 'sp_shardfall')!.text);
  });
});
