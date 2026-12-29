import { describe, expect, it } from 'vitest';
import type { CoreState } from '@game/core';
import { CORE_AWAKENINGS, CORE_SHARDS } from '@game/content';
import { GROW, grown } from './coreCard';
import { coreChange, coreFed, learnedFrom, shardSteps } from '../coreFace';
import { FireBuf, RAMP_STEP } from '../felFire/fireMesh';
import { CORE_FUEL, drawShard, drawStir, drawWake, SHARD, shardPose, type Sheets, STIR, stirPose, WAKE, wakePose } from './coreShardDraw';
import { CORE_CLIPS, shardMix, stirMix, wakeMix } from './coreShardMix';

const core = (shards: Record<string, number>, awake: string[] = []): CoreState => ({ pulse: 1, shards, given: {}, bought: 0, awake });

/** R-FX-CORE-SHARD-01 */
describe('what the Core plays', () => {
  it('every Shard has a cut-out crystal to fly with, and no retired one is still loaded', () => {
    const gems = Object.keys(import.meta.glob('./gems/*.webp')).map((f) => f.slice(7, -5)).sort();
    expect(gems).toEqual(CORE_SHARDS.map((x) => x.id).sort());
  });
  it('a new Shard, two at once, an Awakening', () => {
    expect(coreChange(core({}), core({ shard_ember: 1 }))).toEqual({ shards: ['shard_ember'] });
    expect(coreChange(core({ shard_pulse: 1 }), core({ shard_pulse: 3 }))).toEqual({ shards: ['shard_pulse', 'shard_pulse'] });
    expect(coreChange(core({ shard_pulse: 6 }), core({ shard_pulse: 6 }, ['mirror']))).toEqual({ awake: 'mirror' });
  });
  it('nothing for other changes, or a whole board put in at once', () => {
    const a = core({ shard_pulse: 1 });
    expect(coreChange(a, { ...a, pulse: 5 })).toBeNull();
    expect(coreChange(core({}), core({ shard_pulse: 6 }))).toBeNull();
    expect(coreChange(undefined, a)).toBeNull();
  });
  it('each Shard has its own socket, and the sixth takes the whole row with it', () => {
    expect(shardSteps(core({}), ['shard_ember']).ins).toEqual([{ id: 'shard_ember', at: 0, n: 6, fills: false }]);
    const two = shardSteps(core({ shard_giant: 4 }), ['shard_giant', 'shard_stone']);
    expect(two.ins.map((s) => s.fills)).toEqual([false, true]);
    expect(two.ins[1]!.at).toBe(0); // Stone stands first in the row
    expect(two.cores.map((c) => Object.values(c.shards).reduce((a, n) => a + n, 0))).toEqual([5, 6]);
    expect(shardSteps(core({ shard_pulse: 6 }, ['mirror']), ['shard_ember']).ins[0]).toMatchObject({ n: 2, fills: false });
  });
  it('the Shards you fed it come back: one of each first, at most six', () => {
    expect(coreFed(core({ shard_pulse: 4, shard_surge: 2 }))).toEqual(['shard_pulse', 'shard_surge', 'shard_pulse', 'shard_pulse', 'shard_pulse', 'shard_surge']);
    expect(coreFed(core(Object.fromEntries(CORE_SHARDS.map((s) => [s.id, 1]))))).toHaveLength(6);
  });
});

describe('what it shows once it is in (R-FX-CORE-GIFTS-01)', () => {
  it('Pulse, Battle and Ember name what the Core does more of, at its new number, once for a pair', () => {
    const now = { ...core({ shard_ember: 2 }), given: { shard_ember: 8 } }, { ins } = shardSteps(core({}), ['shard_ember', 'shard_ember'], now);
    expect(ins.map((x) => x.learned)).toEqual([undefined, { mech: 'echo', name: 'Echo', gain: '+8/+8' }]);
    expect(learnedFrom('shard_pulse', { ...now, pulse: 9 })!.gain).toBe('+9');
    expect(learnedFrom('shard_stone', now)).toBeUndefined();
  });
  it('a Giant Shard grows the Core and brings it home', () => {
    expect(Math.max(...Array.from({ length: 60 }, (_, i) => grown(i * 20)))).toBeGreaterThan(1.25);
    expect([grown(0), grown(GROW.ms)]).toEqual([1, 1]);
  });
  it('nothing in the Core\'s scenes shakes the table (owner: "no screen shaking please")', () => {
    const src = import.meta.glob(['./*.ts', '!./*.test.ts', '../tribeBuff/looks/core.ts'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
    for (const [f, text] of Object.entries(src)) expect(text, f).not.toMatch(/shake\w*\(/i);
  });
});

describe('the picture', () => {
  const sheets = (): Sheets & { seen: string[] } => { const seen: string[] = []; return { under: new FireBuf(), back: new FireBuf(), over: new FireBuf(), seen, gem: (id) => { seen.push(id); } }; };
  const ROW = { to: { x: -76, y: 112 }, feed: [-76, -46, -15, 15, 46, 76].map((x) => ({ x, y: 112 })) };
  const AT = { x: 600, y: 400, s: 1, taunt: false };
  const play = (draw: (o: Sheets, t: number) => void, end: number): { most: number; left: number; low: number; high: number } => {
    const o = sheets(); let most = 0, low = 1e9, high = 0;
    for (let t = 0; t <= end + 20; t += 10) {
      for (const b of [o.under, o.back, o.over]) b.reset();
      draw(o, t);
      for (const b of [o.under, o.back, o.over]) { most = Math.max(most, b.n); for (let i = 0; i < b.n; i++) { const s = b.v[i * 20 + 8]!; low = Math.min(low, s); high = Math.max(high, s); } }
    }
    return { most, left: o.under.n + o.back.n + o.over.n, low, high };
  };
  it('every Shard and every Awakening has its own colours, fits its surfaces and leaves nothing behind', () => {
    const sets = CORE_FUEL.ramps!.length;
    expect(sets).toBe(CORE_SHARDS.length); // an Awakening wears its own Shard's colours
    for (const a of CORE_AWAKENINGS) expect(CORE_SHARDS.some((x) => x.id === `shard_${a.id}` && x.awake === a.id), a.id).toBe(true);
    const all = [...CORE_SHARDS.map((s) => play((o, t) => drawShard(o, t, s.id, { x: 100, y: 700 }, { ...AT, taunt: s.id === 'shard_stone' }, ROW), SHARD.end)),
      ...CORE_AWAKENINGS.map((a) => play((o, t) => drawWake(o, t, coreFed(core({ shard_pulse: 6 })), a.id, AT), WAKE.end))];
    all.forEach((r, i) => { expect(r.most).toBeGreaterThan(40); expect(r.most).toBeLessThan(1400); expect(r.left).toBe(0); expect(r.high).toBeLessThan(sets * RAMP_STEP); if (i > 0 && i < CORE_SHARDS.length) expect(r.low).toBeGreaterThanOrEqual(RAMP_STEP); });
  });
  it('the full row stirs the Core once, briefly, and leaves nothing behind (R-FX-CORE-STIR-01)', () => {
    const six = shardSteps(core({ shard_pulse: 4 }), ['shard_ember', 'shard_stone']).ins;
    expect(six[0]!.row).toBeUndefined();
    expect(six[1]!.row).toEqual(['shard_stone', 'shard_pulse', 'shard_pulse', 'shard_pulse', 'shard_pulse', 'shard_ember']);
    const r = play((o, t) => drawStir(o, t, six[1]!.row!, AT, ROW.feed), STIR.end);
    expect(r.most).toBeLessThan(70); expect(r.left).toBe(0);
    expect(stirMix()).toHaveLength(1);
    expect(STIR.open).toBeLessThan(500);
    let was = stirPose(0).s; expect(was).toBeCloseTo(1, 3);
    for (let t = 8; t <= STIR.end; t += 8) { const s = stirPose(t).s; expect(Math.abs(s - was), `${t}`).toBeLessThan(0.02); was = s; }
    expect(was).toBeCloseTo(1, 3);
  });
  it('the light goes round both sides of the card', () => {
    const o = sheets(); drawShard(o, SHARD.land + 240, 'shard_pulse', null, AT, ROW);
    const xs = Array.from({ length: o.under.n }, (_, i) => o.under.v[i * 20]!);
    expect(Math.min(...xs)).toBeLessThan(AT.x - 55); expect(Math.max(...xs)).toBeGreaterThan(AT.x + 55);
  });
  it('only the Shards meant to send out a ring draw one (R-FX-CORE-SHARD-01)', () => {
    const at = (id: string): number => { const o = sheets(); drawShard(o, SHARD.land + 240, id, null, AT, ROW); return o.under.n; };
    expect(at('shard_stone')).toBeLessThan(20); expect(at('shard_pulse')).toBeGreaterThan(20);
  });
  it('the crystal is there until it is in, and the Core ends at its own size', () => {
    const o = sheets(); drawShard(o, SHARD.set - 10, 'shard_pulse', null, AT, ROW); expect(o.seen).toEqual(['shard_pulse']);
    drawShard(o, SHARD.set + 10, 'shard_pulse', null, AT, ROW); expect(o.seen).toHaveLength(1);
    expect(shardPose(SHARD.end).s).toBeCloseTo(1, 3); expect(wakePose(WAKE.end, 6).s).toBeCloseTo(1, 3);
  });
});

describe('the sound', () => {
  it('every Shard ends on its own, on the landing, and one tap for each Shard that comes back', () => {
    for (const s of CORE_SHARDS) expect(shardMix(s.id).at(-1)![0]).toBe(SHARD.land + 15);
    expect(wakeMix(4).filter((c) => c[1] === 'fx/glass-pop')).toHaveLength(4);
    expect(CORE_CLIPS).toContain('fx/evolve-reveal-b');
  });
});
