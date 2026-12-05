/**
 * OTHER GAMES' POP-UPS AND THE SPECTATOR SETTINGS (R-SPECTATE-POPUPS-01, R-SPECTATE-PREFS-01): the settings gate every
 * pop-up; never the watched game or a finished one; one at a time with a single newest waiting; the gap and the show
 * time; Jump to Final 2s switches instead of popping; stored settings are cleaned.
 */
import { describe, expect, it } from 'vitest';
import type { LiveGameRow } from './liveRemote';
import { LIVE_EVENT_KINDS, watchNextOf, type LiveEvent } from './liveRoom';
import { decideMoment, dismiss, EMPTY_QUEUE, offer, POPUP_GAP_MS, POPUP_SHOW_MS, tick, type Popup } from './livePopups';
import { parseSpectatorPrefs, popupWanted, SPECTATOR_PREFS_DEFAULT } from './spectatorPrefs';

const st = (left: number) => ({ v: 1, mode: 'ranked', hero: null, round: 5, phase: 'shop', health: 20, armor: 0, tier: 3, place: { rank: 1, left }, vs: null });
const row = (id: string, o: Partial<LiveGameRow> = {}): LiveGameRow => ({
  game_id: id, display_name: id, hero_id: 'h', cosmetics: null, division_index: 3, rank_points: 10, rating: 1500, round: 5,
  phase: 'shop', placement: null, spectators: 0, started_at: '', mode: null, live_host: 'cf:x', ...o,
});
const ev = (kind: LiveEvent['kind'], gameId: string, at = 0): LiveEvent => ({ kind, gameId, at });
const pop = (id: string, at = 0): Popup => ({ e: ev('knockout', id, at), row: row(id), shownAt: 0 });
const P = SPECTATOR_PREFS_DEFAULT;

describe('the settings gate the pop-ups', () => {
  const rows = [row('me'), row('x'), row('f2', { status: st(2) }), row('done', { phase: 'end' })];
  it('every pop-up starts OFF; each moment switch decides (R-SPECTATE-POPUPS-02)', () => {
    for (const k of LIVE_EVENT_KINDS) expect(P.events[k]).toBe(false);
    expect(P.jumpFinal2).toBe(false);
    expect(P.autoFollow).toBe(false);
    for (const k of LIVE_EVENT_KINDS) expect(decideMoment(ev(k, 'x'), P, rows[0]!, rows)).toBe('none');
    const on = { ...P, events: { ...P.events, knockout: true, rune: true, ancient: true } };
    expect(decideMoment(ev('knockout', 'x'), on, rows[0]!, rows)).toBe('pop');
    expect(decideMoment(ev('rune', 'x'), on, rows[0]!, rows)).toBe('pop');
    expect(decideMoment(ev('ancient', 'x'), on, rows[0]!, rows)).toBe('pop');
    expect(decideMoment(ev('triple', 'x'), on, rows[0]!, rows)).toBe('none');
    expect(popupWanted({ ...P, events: { ...P.events, fight: true } }, 'fight')).toBe(true);
  });
  it('a game starting pops up only when a friend plays it', () => {
    const on = { ...P, events: { ...P.events, friend: true } };
    expect(decideMoment(ev('friend', 'x'), on, rows[0]!, rows)).toBe('none');
    expect(decideMoment(ev('friend', 'x'), on, rows[0]!, rows, new Set(['x']))).toBe('pop');
    expect(decideMoment(ev('friend', 'x'), P, rows[0]!, rows, new Set(['x']))).toBe('none');
  });
  it('never the game I watch, never a finished or unknown game', () => {
    const on = { ...P, events: { ...P.events, knockout: true } };
    expect(decideMoment(ev('knockout', 'me'), on, rows[0]!, rows)).toBe('none');
    expect(decideMoment(ev('knockout', 'done'), on, rows[0]!, rows)).toBe('none');
    expect(decideMoment(ev('knockout', 'gone'), on, rows[0]!, rows)).toBe('none');
  });
  it('Jump to Final 2s switches to a Final Two instead of popping it', () => {
    expect(decideMoment(ev('final2', 'f2'), { ...P, jumpFinal2: true }, rows[0]!, rows)).toBe('jump');
    expect(decideMoment(ev('final2', 'f2'), { ...P, events: { ...P.events, final2: true } }, rows[0]!, rows)).toBe('pop');
    expect(decideMoment(ev('final2', 'f2'), P, rows[0]!, rows)).toBe('none');
  });
  it('stored settings are cleaned: unknown or wrong values fall back to the defaults', () => {
    expect(parseSpectatorPrefs(null)).toEqual(P);
    expect(parseSpectatorPrefs({ popups: 'yes', events: { fight: true, final2: 3, rune: true }, autoFollow: true, railOpen: false, director: { phase: 'odd', gold: true, rank: 'x' } })).toEqual({
      ...P, events: { ...P.events, fight: true, rune: true }, autoFollow: true, railOpen: false, director: { ...P.director, gold: true },
    });
  });
});

describe('watch next when the game ends (R-SPECTATE-WATCHNEXT-01)', () => {
  it('the featured game, else the hottest; never the ended game, a finished one or a full one', () => {
    const rows = [row('ended', { round: 20 }), row('feat', { round: 3 }), row('hot', { round: 9 }), row('full', { round: 12, spectators: 20 }), row('done', { phase: 'end' })];
    expect(watchNextOf(rows, { gameId: 'feat', since: 0 }, 'ended')?.game_id).toBe('feat');
    expect(watchNextOf(rows, { gameId: 'ended', since: 0 }, 'ended')?.game_id).toBe('hot');
    expect(watchNextOf(rows, null, 'ended')?.game_id).toBe('hot');
    expect(watchNextOf([row('versus:cf:r')], null, 'cf:r')).toBeNull(); // a room's reference names it too
    expect(watchNextOf([row('ended')], null, 'ended')).toBeNull();
  });
});

describe('one at a time, rate limited', () => {
  it('the first shows at once; the next waits (only the newest waits); the gap and the show time hold', () => {
    let q = offer(EMPTY_QUEUE, pop('a'), 0);
    expect(q.current?.e.gameId).toBe('a');
    q = offer(q, pop('b'), 1000);
    q = offer(q, pop('c'), 2000);
    expect(q.current?.e.gameId).toBe('a');
    expect(q.pending?.e.gameId).toBe('c'); // b was replaced: no stale queue
    q = tick(q, POPUP_SHOW_MS - 1);
    expect(q.current?.e.gameId).toBe('a');
    q = tick(q, POPUP_SHOW_MS);
    expect(q.current).toBeNull(); // a left; c waits for the gap
    expect(q.pending?.e.gameId).toBe('c');
    q = tick(q, POPUP_GAP_MS);
    expect(q.current?.e.gameId).toBe('c');
    expect(q.current?.shownAt).toBe(POPUP_GAP_MS);
  });
  it('a dismissed pop-up does not let the next one skip the gap', () => {
    let q = offer(EMPTY_QUEUE, pop('a'), 0);
    q = dismiss(q);
    q = offer(q, pop('b'), 100);
    expect(q.current).toBeNull();
    expect(tick(q, POPUP_GAP_MS).current?.e.gameId).toBe('b');
  });
});
