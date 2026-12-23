import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { buildBeats } from '../combatBeats';
import { computeFrame } from '../useCombatReplay';
import { compileMoments } from './compile';
import { dawnclawCallOf, isJoinedShout, pairDawnclawCalls } from './dawnclawCalls';
import { replayOrder } from './replayOrder';

/**
 * R-DAWNCLAW-WRAP-01 (owner 2026-12-20: "the effect needs to happen at the same time for both. Both sides need to happen."):
 * Dawnclaw's call reaches both neighbours at once, so in the replay the left and right Shouts of one call are ONE moment, a
 * Gilded Dawnclaw makes two calls whatever order the engine fired them in, and the board after each call equals the engine.
 * Ryme (the same engine effect) keeps one Shout per moment.
 */
type Shout = Extract<CombatEvent, { type: 'shout' }>;
const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARD_INDEX[cardId]!;
  return { cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
};
const fight = (left: string | null, mid: string, right: string | null, golden = false, seed = 3) => simulate(
  [...(left ? [bm(left, { health: 60 })] : []), bm(mid, { keywords: ['T'], golden }), ...(right ? [bm(right, { health: 60 })] : [])],
  [{ cardId: 'sandbag', attack: 30, health: 200, keywords: [] } as unknown as BoardMinion],
  makeRng(seed), CARD_INDEX, combatSide({ tier: 6, poolIds: Object.keys(CARD_INDEX) } as never), combatSide({ tier: 6 }),
);
const shoutsOf = (ev: readonly CombatEvent[], src: string) => ev.map((e, i) => [e, i] as const).filter(([e]) => e.type === 'shout' && (e as Shout).source === src && (e as Shout).target !== src);
const momentOf = (ev: CombatEvent[], i: number) => compileMoments(ev).findIndex((m) => i >= m.start && i < m.end);
const json = (x: unknown) => JSON.stringify(x);
/** What the board shows at a prefix: every body's numbers. */
const board = (r: ReturnType<typeof fight>, ev: CombatEvent[], n: number) => { const f = computeFrame(r.initial, ev, n, n, new Map()); return json([...f.player, ...f.enemy].filter((u) => u.alive && !u.ghost).map((u) => [u.uid, u.attack, u.health])); };

describe('Dawnclaw in combat: one moment per call', () => {
  it('plain, two Shout neighbours: both Shouts share one moment, and it is one call to both', () => {
    const r = fight('d2_broodfire', 'b2_dawnclaw', 'd2_broodfire');
    const dc = r.initial.player[1]!.uid;
    const ev = replayOrder(r.events);
    const s = shoutsOf(ev, dc);
    expect(s).toHaveLength(2);
    expect(momentOf(ev, s[0]![1])).toBe(momentOf(ev, s[1]![1]));
    expect(isJoinedShout(s[1]![0])).toBe(true);
    expect(dawnclawCallOf(s[0]![0])).toMatchObject({ source: dc, targets: [r.initial.player[0]!.uid, r.initial.player[2]!.uid], index: 0, count: 1 });
    // compileMoments and its oracle agree
    expect(compileMoments(ev).map((m) => [m.start, m.end])).toEqual(buildBeats(ev).map((b) => [b.start, b.end]));
  });

  it('gilded: L, L, R, R become two calls (L+R, L+R), each one moment', () => {
    const r = fight('d2_broodfire', 'b2_dawnclaw', 'd2_broodfire', true);
    const [l, dcm, rr] = r.initial.player;
    const ev = replayOrder(r.events);
    const s = shoutsOf(ev, dcm!.uid);
    expect(s.map(([e]) => (e as Shout).target)).toEqual([l!.uid, rr!.uid, l!.uid, rr!.uid]);
    expect(momentOf(ev, s[0]![1])).toBe(momentOf(ev, s[1]![1]));
    expect(momentOf(ev, s[2]![1])).toBe(momentOf(ev, s[3]![1]));
    expect(momentOf(ev, s[2]![1])).toBeGreaterThan(momentOf(ev, s[1]![1]));
    expect(dawnclawCallOf(s[2]![0])).toMatchObject({ index: 1, count: 2 });
  });

  it('the board after every call equals the engine, and the final board is the same', () => {
    for (const golden of [false, true]) {
      const r = fight('d2_broodfire', 'b2_dawnclaw', 'd2_broodfire', golden);
      const ev = replayOrder(r.events);
      expect(board(r, ev, ev.length)).toBe(board(r, r.events, r.events.length));
      // After each call's moment, once every event before its end is from the raw prefix, the fold is the engine's.
      const at = new Map(r.events.map((e, i) => [e, i]));
      let max = -1;
      ev.forEach((e, k) => {
        max = Math.max(max, at.get(e) ?? k);
        if (max === k) expect(board(r, ev, k + 1), `prefix ${k + 1}`).toBe(board(r, r.events, k + 1));
      });
    }
  });

  it('one neighbour with a Shout (the other has none, or it is the end of the row): one call, to that neighbour only', () => {
    for (const [left, right] of [['d2_broodfire', 'sandbag'], [null, 'd2_broodfire']] as const) {
      const r = fight(left, 'b2_dawnclaw', right);
      const dc = r.initial.player.find((m) => m.cardId === 'b2_dawnclaw')!.uid;
      const ev = replayOrder(r.events);
      const s = shoutsOf(ev, dc);
      expect(s).toHaveLength(1);
      expect(dawnclawCallOf(s[0]![0])).toMatchObject({ targets: [(s[0]![0] as Shout).target], count: 1 });
    }
  });

  it('no neighbour with a Shout: nothing to pair, the log is untouched', () => {
    const r = fight('sandbag', 'b2_dawnclaw', 'sandbag');
    expect(pairDawnclawCalls(r.events)).toBe(r.events);
  });

  it('Ryme, the same engine effect, keeps one Shout per moment', () => {
    const r = fight('d2_broodfire', 'ryme', 'd2_broodfire');
    const ry = r.initial.player[1]!.uid;
    const ev = replayOrder(r.events);
    const s = shoutsOf(ev, ry);
    expect(s).toHaveLength(2);
    expect(momentOf(ev, s[1]![1])).toBeGreaterThan(momentOf(ev, s[0]![1]));
    expect(isJoinedShout(s[1]![0])).toBe(false);
  });

  it('a Shout whose consequences would not commute keeps the engine order (each fire its own call)', () => {
    // Two summoning Shouts on the same side: each summon's slot index counts the other.
    const ev: CombatEvent[] = [
      { type: 'shout', source: 'd', target: 'a', srcCard: 'b2_dawnclaw' },
      { type: 'summon', minion: { uid: 'x' } as never, side: 'player', index: 1 },
      { type: 'buff', target: 'x', attack: 1, health: 1 } as never,
      { type: 'dmg', target: 'x', amount: 1, remainingHp: 1 } as never,
      { type: 'shout', source: 'd', target: 'b', srcCard: 'b2_dawnclaw' },
      { type: 'buff', target: 'x', attack: 0, health: 2 } as never,
    ];
    expect(pairDawnclawCalls(ev)).toBe(ev);
    expect(dawnclawCallOf(ev[4])).toMatchObject({ targets: ['b'], index: 1, count: 2 });
  });
});
