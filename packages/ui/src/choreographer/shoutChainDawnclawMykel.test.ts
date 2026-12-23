import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, reduce, reduceWithPresentation, type Action, type BoardCard, type RunState } from '@game/sim';
import { compileTimeline } from './compileTimeline';
import { normalizePresentationBatch } from './adapters/presentationBatchAdapter';
import type { CompiledBeat, CompiledTimeline } from './timelineTypes';
import { compileMoments } from '../choreo/compile';
import { replayOrder } from '../choreo/replayOrder';
import { isShoutChainTrigger, planShoutChain } from '../choreo/shoutChain';
import { WRAP } from '../dawnclawWrap/wrapTiming';

/**
 * R-SHRIEKER-BEATS-01, extended (owner 2026-10-10: "dawnclaw and mykel should also do one at a time"). Ryme's Echo (the same
 * factory as Dawnclaw's) and High King Mykel present every Shout they trigger as its OWN beat, left neighbour first, each with the
 * trigger-er's tribe tendril: in the beat batch (End of Turn + Beat Lab), in the Shop's mid-turn chain (`shoutLinkFx`), and in
 * combat (one moment per `shout` fire). Presentation only.
 *
 * DAWNCLAW SINCE 2026-12-20 (R-DAWNCLAW-WRAP-01, owner: "the effect needs to happen at the same time for both. Both sides need to
 * happen."): its call sets off BOTH neighbours' Shouts at the same moment, in every phase; a Gilded one calls twice, `WRAP.again`
 * apart, both neighbours each time.
 *
 * Owner card notes 2026-11-29 (every set): a plain Dawnclaw triggers BOTH neighbours once each (left, then right) and a Gilded
 * one triggers each twice (L, L, R, R), exactly as Ryme does. (From 2026-11-06 a plain one triggered ONE seeded
 * neighbour and a Gilded one both, once each.)
 */
const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const set2 = (x: Partial<RunState>): RunState => ({
  ...createRun(3, 'runesmith', 'ascent', CONFIG.defaultLine, 'set2'),
  tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], wave: 7, tier: 6, phase: 'recruit', embers: 40, hand: [], board: [], ...x,
} as RunState);

const compile = (s: RunState, a: Action): CompiledTimeline => compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, a, true).batch!));
const links = (t: CompiledTimeline): CompiledBeat[] => t.beats.filter((b) => b.chainLink).sort((a, b) => a.startMs - b.startMs);

/** Broodfire (Shout: your Dragons +3/+2) on both sides of the trigger-er. */
const dawnclaw = (golden = false) => set2({
  board: [bc('bf1', 'd2_broodfire'), bc('dc', 'b2_dawnclaw', { golden }), bc('bf2', 'd2_broodfire')],
  hand: [bc('o', 'ossuaryrite')],
});
const castRite: Action = { type: 'play', uid: 'o', targetUid: 'dc' } as Action;
/** Ryme: the same factory without `one`, so both neighbours fire, and Gilded fires each twice. */
const ryme = (golden = false) => set2({
  board: [bc('bf1', 'd2_broodfire'), bc('dc', 'ryme', { golden }), bc('bf2', 'd2_broodfire')],
  hand: [bc('o', 'ossuaryrite')],
});
const mykel = (golden: boolean) => set2({
  board: [bc('bf1', 'd2_broodfire'), bc('my', 'dw_brisbane', { golden, spellProgress: 7 }), bc('bf2', 'd2_broodfire')],
  hand: [bc('g', 'growth')],
});
const castGrowth: Action = { type: 'play', uid: 'g', targetUid: 'bf1' } as Action;

describe('Dawnclaw (Shop Echo): one call sets off both neighbours\' Shouts at the same moment (R-DAWNCLAW-WRAP-01)', () => {
  it('plain (both neighbours, once each): the two Shouts start together and land as the rings close, from Dawnclaw', () => {
    const l = links(compile(dawnclaw(), castRite));
    expect(l.map((b) => b.source.uid).sort()).toEqual(['bf1', 'bf2']);
    expect(l[1]!.startMs).toBe(l[0]!.startMs);
    expect(l.every((b) => b.deliveryMs - b.startMs >= WRAP.hit)).toBe(true);
    expect(l.every((b) => b.chainLink!.from.uid === 'dc')).toBe(true);
  });
  it('gilded (each neighbour twice): two calls, both neighbours each time, the second `WRAP.again` after the first', () => {
    const l = links(compile(dawnclaw(true), castRite));
    expect(l.map((b) => b.source.uid)).toEqual(['bf1', 'bf2', 'bf1', 'bf2']);
    expect(l[1]!.startMs).toBe(l[0]!.startMs);
    expect(l[3]!.startMs).toBe(l[2]!.startMs);
    expect(l[2]!.startMs - l[0]!.startMs).toBe(WRAP.again);
    expect(l.every((b) => b.chainLink!.from.uid === 'dc')).toBe(true);
  });
  it('a gilded Ryme triggers each neighbour twice: L, L, R, R (the engine order, both phases), each its own beat', () => {
    const l = links(compile(ryme(true), castRite));
    expect(l.map((b) => b.source.uid)).toEqual(['bf1', 'bf1', 'bf2', 'bf2']);
    for (let i = 1; i < l.length; i++) expect(l[i]!.startMs).toBeGreaterThanOrEqual(l[i - 1]!.recoveryEndMs);
  });
  it('the Shop chain records one link per fire, each owning ITS buff records, both links of the call at once', () => {
    const s = reduce(dawnclaw(), castRite);
    expect(s.shoutLinkFx!.map((x) => [x.fromUid, x.toUid])).toEqual([['dc', 'bf1'], ['dc', 'bf2']]);
    const plan = planShoutChain(s.shoutLinkFx!, s.recruitBuffFx);
    for (const p of plan.links) {
      expect(p.buffs.length, 'each fire produced its own buff records').toBeGreaterThan(0);
      expect(p.buffs.every((b) => b.sourceUid === p.link.toUid)).toBe(true); // the Shout's owner buffs, not Dawnclaw
    }
    expect(plan.links.map((p) => p.linkAtMs)).toEqual([0, 0]);
    expect(plan.links.map((p) => p.buffAtMs)).toEqual([WRAP.hit, WRAP.hit]);
    expect(plan.links.every((p) => p.wrap)).toBe(true);
    // A gilded one: two calls, `WRAP.again` apart; a destroyed one waits for its Echo skull to burst.
    const g = reduce(dawnclaw(true), castRite);
    expect(planShoutChain(g.shoutLinkFx!, g.recruitBuffFx).links.map((p) => p.linkAtMs)).toEqual([0, WRAP.again, 0, WRAP.again]); // the links are L, L, R, R
    expect(planShoutChain(g.shoutLinkFx!, g.recruitBuffFx, null, () => 450).links.map((p) => p.linkAtMs)).toEqual([450, 450 + WRAP.again, 450, 450 + WRAP.again]);
  });
  it('Ryme and Mykel stay one at a time in the Shop chain', () => {
    const s = reduce(ryme(), castRite);
    expect(planShoutChain(s.shoutLinkFx!, s.recruitBuffFx).links.map((p) => p.linkAtMs)[1]).toBeGreaterThan(0);
    const m = reduce(mykel(true), castGrowth);
    expect(planShoutChain(m.shoutLinkFx!, m.recruitBuffFx).links.map((p) => p.linkAtMs)[1]).toBeGreaterThan(0);
  });
});

describe('High King Mykel: each Shout it triggers is its own beat, left first, dwarf tendril', () => {
  it('gilded (both neighbours): two chain beats, left then right, from Mykel', () => {
    const l = links(compile(mykel(true), castGrowth));
    expect(l.map((b) => b.source.uid)).toEqual(['bf1', 'bf2']);
    expect(l[1]!.startMs).toBeGreaterThanOrEqual(l[0]!.recoveryEndMs);
    expect(l.every((b) => b.chainLink!.from.uid === 'my')).toBe(true);
    const s = reduce(mykel(true), castGrowth);
    expect(s.shoutLinkFx!.map((x) => [x.fromUid, x.toUid])).toEqual([['my', 'bf1'], ['my', 'bf2']]);
  });
  it('plain (one random neighbour): one link, still with its tendril', () => {
    const s = reduce(mykel(false), castGrowth);
    expect(s.shoutLinkFx).toHaveLength(1);
    expect(['bf1', 'bf2']).toContain(s.shoutLinkFx![0]!.toUid);
  });
});

describe('presentation only: outcomes and determinism unchanged', () => {
  it('the batch path and plain reduce land the same board, and a re-run is byte-identical', () => {
    for (const [s, a] of [[dawnclaw(), castRite], [dawnclaw(true), castRite], [mykel(true), castGrowth]] as const) {
      const withBatch = reduceWithPresentation(s, a, true).state;
      const plain = reduce(s, a);
      expect(JSON.stringify(withBatch.board)).toBe(JSON.stringify(plain.board));
      expect(JSON.stringify(compile(s, a))).toBe(JSON.stringify(compile(s, a)));
    }
  });
  it('each fire still pays: a plain Dawnclaw fires both Broodfire Shouts once, each giving the OTHER Dragons +3 (2026-12-10); a Gilded one twice', () => {
    const from = (s: RunState, uid: string) => (s.board.find((c) => c.uid === uid)!.buffs ?? []).filter((b) => b.source === 'Broodfire').reduce((t, b) => t + b.attack, 0);
    const plain = reduce(dawnclaw(), castRite);
    expect(from(plain, 'bf1')).toBe(2); // +2 since 2026-12-15. bf2's fire only: Broodfire never buffs itself
    expect(from(plain, 'bf2')).toBe(2);
    const gilded = reduce(dawnclaw(true), castRite);
    expect(from(gilded, 'bf1')).toBe(4); // each Broodfire fired twice
    expect(from(gilded, 'bf2')).toBe(4);
  });
});

describe('Dawnclaw in COMBAT: one moment per call, both neighbours\' Shouts in it (R-DAWNCLAW-WRAP-01)', () => {
  const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
    const d = CARD_INDEX[cardId]!;
    return { cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
  };
  const fight = (golden: boolean) => simulate(
    [bm('d2_broodfire', { health: 60 }), bm('b2_dawnclaw', { keywords: ['T'], golden }), bm('d2_broodfire', { health: 60 })],
    [{ cardId: 'sandbag', attack: 30, health: 200, keywords: [] } as unknown as BoardMinion],
    makeRng(3), CARD_INDEX, combatSide({ tier: 6, poolIds: Object.keys(CARD_INDEX) } as never), combatSide({ tier: 6 }),
  );
  const shoutsOf = (events: readonly CombatEvent[], dc: string) => events.map((e, i) => [e, i] as const).filter(([e]) => e.type === 'shout' && (e as Extract<CombatEvent, { type: 'shout' }>).source === dc);
  it('plain: the engine fires the left Shout, then the right; on screen both are one moment', () => {
    const r = fight(false);
    const uids = r.initial.player.map((m) => m.uid);
    const dc = uids[1]!;
    expect(shoutsOf(r.events, dc).map(([e]) => (e as Extract<CombatEvent, { type: 'shout' }>).target)).toEqual([uids[0], uids[2]]);
    const ev = replayOrder(r.events), shouts = shoutsOf(ev, dc);
    const moments = compileMoments(ev);
    const momentOf = (i: number) => moments.findIndex((m) => i >= m.start && i < m.end);
    expect(momentOf(shouts[1]![1])).toBe(momentOf(shouts[0]![1]));
  });
  it('gilded: the engine fires L, L, R, R; on screen two moments, each with both neighbours', () => {
    const r = fight(true);
    const uids = r.initial.player.map((m) => m.uid);
    const dc = uids[1]!;
    expect(shoutsOf(r.events, dc).map(([e]) => (e as Extract<CombatEvent, { type: 'shout' }>).target)).toEqual([uids[0], uids[0], uids[2], uids[2]]);
    const ev = replayOrder(r.events), shouts = shoutsOf(ev, dc);
    expect(shouts.map(([e]) => (e as Extract<CombatEvent, { type: 'shout' }>).target)).toEqual([uids[0], uids[2], uids[0], uids[2]]);
    const moments = compileMoments(ev);
    const momentOf = (i: number) => moments.findIndex((m) => i >= m.start && i < m.end);
    expect(momentOf(shouts[1]![1])).toBe(momentOf(shouts[0]![1]));
    expect(momentOf(shouts[3]![1])).toBe(momentOf(shouts[2]![1]));
    expect(momentOf(shouts[2]![1])).toBeGreaterThan(momentOf(shouts[0]![1]));
    expect(isShoutChainTrigger('b2_dawnclaw')).toBe(true);
    expect(isShoutChainTrigger('dw_brisbane')).toBe(true);
    expect(isShoutChainTrigger('d2_shrieker')).toBe(true);
    expect(isShoutChainTrigger('d2_broodfire')).toBe(false);
  });
});
