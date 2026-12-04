/**
 * THE LIVE ROOM's logic (R-LIVE-ROOM-FEATURED-01, R-LIVE-ROOM-EVENTS-01, R-LIVE-ROOM-POLL-01): the heat order, the
 * featured game's hold, moments from listing deltas, Hot right now, the shared listing's fold, and the optional triple
 * field in the game status.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { LiveGameRow } from './liveRemote';
import { byHeat, compareHeat, detectEvents, EVENT_TTL_MS, FEATURE_HOLD_MS, freshEvents, hotCards, pickFeatured, tagOf } from './liveRoom';
import { applyListing, onLiveRoomEvent, resetLiveRoomForTests, useLiveRoom } from './liveRoomStore';
import { lobbyStatusNow, parseGameStatus } from '../friends/gameStatus';
import { featuredTag, final2Place, momentLabel, shortStep } from './liveRoomText';

const st = (o: { round?: number; phase?: 'shop' | 'combat'; left?: number; rank?: number; health?: number; triples?: number; foe?: string } = {}) => ({
  v: 1, mode: 'ranked', hero: null, round: o.round ?? 5, phase: o.phase ?? 'shop', health: o.health ?? 20, armor: 0, tier: 3,
  place: o.left ? { rank: o.rank ?? 1, left: o.left } : null, vs: null,
  ...(o.triples ? { triples: o.triples } : {}), ...(o.foe ? { step: 'fight', foe: o.foe } : {}),
});
const row = (id: string, o: Partial<LiveGameRow> = {}): LiveGameRow => ({
  game_id: id, display_name: id.toUpperCase(), hero_id: 'h', cosmetics: null, division_index: 3, rank_points: 10, rating: 1500, round: 5,
  phase: 'shop', placement: null, spectators: 0, started_at: '', mode: null, live_host: 'cf:x', ...o,
});

afterEach(() => resetLiveRoomForTests());

describe('the heat order', () => {
  it('Final Two, then fewest left, then round, then rank, then watchers, then the id', () => {
    const f2 = row('f2', { round: 3, status: st({ round: 3, left: 2 }) });
    const left3 = row('l3', { round: 4, status: st({ round: 4, left: 3 }) });
    const left5late = row('l5', { round: 12, status: st({ round: 12, left: 5 }) });
    const r9 = row('r9', { round: 9 });
    const r9rank = row('r9rank', { round: 9, division_index: 8 });
    const r9watch = row('r9w', { round: 9, spectators: 5 });
    const tieA = row('a', { round: 2 });
    const tieB = row('b', { round: 2 });
    const ended = row('end', { phase: 'end', round: 20 });
    const order = byHeat([tieB, ended, r9watch, tieA, r9, left5late, r9rank, left3, f2]).map((r) => r.game_id);
    expect(order).toEqual(['f2', 'l3', 'l5', 'r9rank', 'r9w', 'r9', 'a', 'b', 'end']);
  });
  it('is stable on ties (the id decides), so the order never flickers', () => {
    expect(compareHeat(row('x'), row('y'))).toBeLessThan(0);
    expect(compareHeat(row('y'), row('x'))).toBeGreaterThan(0);
    expect(compareHeat(row('x'), row('x'))).toBe(0);
  });
});

describe('the featured game and its hold', () => {
  it('picks the hottest, holds it 30 s against a hotter game, then switches', () => {
    const a = row('a', { round: 6 });
    const b = row('b', { round: 9 });
    let f = pickFeatured([a], null, 0);
    expect(f).toEqual({ gameId: 'a', since: 0 });
    f = pickFeatured([a, b], f, 10_000);
    expect(f!.gameId).toBe('a'); // held
    f = pickFeatured([a, b], f, FEATURE_HOLD_MS);
    expect(f).toEqual({ gameId: 'b', since: FEATURE_HOLD_MS });
  });
  it('a Final Two takes over at once', () => {
    const a = row('a', { round: 9 });
    const f2 = row('f2', { round: 3, status: st({ round: 3, left: 2 }) });
    const f = pickFeatured([a, f2], { gameId: 'a', since: 0 }, 1000);
    expect(f).toEqual({ gameId: 'f2', since: 1000 });
  });
  it('an ended or vanished game is replaced at once; nothing live is null', () => {
    expect(pickFeatured([row('a', { phase: 'end' }), row('b')], { gameId: 'a', since: 0 }, 5)!.gameId).toBe('b');
    expect(pickFeatured([row('b')], { gameId: 'gone', since: 0 }, 5)!.gameId).toBe('b');
    expect(pickFeatured([row('a', { phase: 'end' })], null, 5)).toBeNull();
  });
});

describe('moments from listing deltas', () => {
  const prev = new Map([
    ['k', row('k', { status: st({ left: 6 }) })],
    ['f', row('f', { status: st({ left: 3 }) })],
    ['t', row('t', { status: st({ triples: 1 }) })],
    ['c', row('c', { phase: 'shop' })],
    ['same', row('same', { status: st({ left: 4 }) })],
  ]);
  it('a knockout, a final two, a triple and a fight start; nothing for an unchanged or new game', () => {
    const next = [
      row('k', { status: st({ left: 5 }) }),
      row('f', { status: st({ left: 2 }) }),
      row('t', { status: st({ triples: 2 }) }),
      row('c', { phase: 'combat', status: st({ phase: 'combat', foe: 'Ann' }) }),
      row('same', { status: st({ left: 4 }) }),
      row('new', { phase: 'combat', status: st({ left: 2 }) }),
    ];
    const ev = detectEvents(prev, next, 100);
    expect(ev).toEqual([
      { kind: 'knockout', gameId: 'k', at: 100, left: 5 },
      { kind: 'final2', gameId: 'f', at: 100, left: 2 },
      { kind: 'triple', gameId: 't', at: 100 },
      { kind: 'fight', gameId: 'c', at: 100, foe: 'Ann' },
      // A game appearing after the first listing: a FRIEND moment (it pops up only for a friend's game).
      { kind: 'friend', gameId: 'new', at: 100 },
    ]);
  });
  it('an older client without the triple field raises no triple', () => {
    const p = new Map([['o', row('o', { status: st() })]]);
    expect(detectEvents(p, [row('o', { status: st() })], 1)).toEqual([]);
  });
  it('moments age out, and Hot right now never repeats a game or shows the featured one', () => {
    const rows = [row('k', { status: st({ left: 5 }) }), row('t'), row('w', { spectators: 9 }), row('c', { phase: 'combat' }), row('feat', { spectators: 30 })];
    const ev = [{ kind: 'knockout' as const, gameId: 'k', at: 0, left: 5 }, { kind: 'triple' as const, gameId: 't', at: 0 }];
    const cards = hotCards(rows, ev, 'feat', 1000);
    expect(cards.map((c) => [c.kind, c.row.game_id])).toEqual([['knockout', 'k'], ['triple', 't'], ['watched', 'w'], ['fight', 'c']]);
    expect(freshEvents(ev, EVENT_TTL_MS)).toEqual([]);
    expect(hotCards(rows, ev, 'feat', EVENT_TTL_MS).map((c) => c.kind)).toEqual(['watched', 'fight']);
    expect(tagOf(rows[0]!, ev, 1000)).toBe('knockout');
    expect(tagOf(rows[3]!, [], 1000)).toBe('fight');
  });
  it('the shared listing folds moments in and tells listeners once', () => {
    const heard: string[] = [];
    onLiveRoomEvent((e) => heard.push(`${e.kind}:${e.gameId}`));
    applyListing([row('a', { status: st({ left: 4 }) })], 1, 0);
    expect(heard).toEqual([]); // first sight: nothing
    applyListing([row('a', { status: st({ left: 2 }) })], 1, 10_000);
    expect(heard).toEqual(['final2:a']);
    expect(useLiveRoom.getState().featured?.gameId).toBe('a');
    expect(useLiveRoom.getState().events).toHaveLength(1);
  });
  it('words: compact values and a tag, never narration; the place only in a Final 2, as a number (R-SPECTATE-COPY-01)', () => {
    expect(shortStep(row('s', { round: 4 }))).toBe('R4 · Shop');
    expect(shortStep(row('f', { round: 6, phase: 'combat' }))).toBe('R6 · Fight');
    expect(shortStep(row('e', { phase: 'end' }))).toBe('Ended');
    expect(momentLabel('final2', 'Quill')).toBe('Final 2, Quill');
    expect(featuredTag(row('f2', { status: st({ left: 2 }) }))).toBe('final2');
    expect(featuredTag(row('c', { phase: 'combat', status: st({ left: 5 }) }))).toBe('fight');
    expect(featuredTag(row('q', { status: st({ left: 5 }) }))).toBeNull();
    expect(final2Place(row('f2', { status: st({ left: 2, rank: 1 }) }))).toBe('1st');
    expect(final2Place(row('k', { status: st({ left: 5, rank: 2 }) }))).toBeNull();
    for (const s of [shortStep(row('a')), momentLabel('triple', 'A')]) expect(s).not.toMatch(/—|--|of \d|Fighting|Shopping/);
  });
});

describe('the triple field is optional and backward compatible', () => {
  it('parses when present, is absent when missing or bad', () => {
    expect(parseGameStatus({ ...st(), triples: 3 })?.triples).toBe(3);
    expect(parseGameStatus(st())).not.toHaveProperty('triples');
    expect(parseGameStatus({ ...st(), triples: 'x' })).not.toHaveProperty('triples');
    expect(parseGameStatus({ ...st(), triples: -1 })).not.toHaveProperty('triples');
  });
  it('the builder sends it only once a triple was made', () => {
    const seats = [{ id: 's0', resolve: 20, armor: 0, alive: true }];
    const run = { heroId: 'h', wave: 4, phase: 'recruit', resolve: 20, armor: 0, tier: 2, lobby: { seats } as never };
    expect(lobbyStatusNow('ranked', run, false)).not.toHaveProperty('triples');
    expect(lobbyStatusNow('ranked', { ...run, triplesMade: 2 }, false)?.triples).toBe(2);
  });
});
