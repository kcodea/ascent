// @vitest-environment jsdom
/**
 * THE THEATER (R-SPECTATE-THEATER-01, R-SPECTATE-LIVERAIL-01, R-SPECTATE-SWITCH-01): the rail's tab order, Prev / Next and
 * the number keys, the geometry, the auto-switch decisions, the stage's theater scale keeping the coordinate rule, and
 * the watch-to-the-end reward after a switch (the old game's end no longer counts; the new game's does).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveGameRow } from './liveRemote';
import { autoFollowTarget, gameAtKey, jumpFinal2Target, railRows, stepGame, theaterRailPx } from './liveTheaterLogic';
import { applyStage, clearStageTheater, installStage, setStageTheater, stageFit, stageTheaterReserve } from '../stage';
import { fakeLiveObject } from './liveFakeObject';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const st = (left: number) => ({ v: 1, mode: 'ranked', hero: null, round: 5, phase: 'shop', health: 20, armor: 0, tier: 3, place: { rank: 1, left }, vs: null });
const row = (id: string, o: Partial<LiveGameRow> = {}): LiveGameRow => ({
  game_id: id, display_name: id, hero_id: 'h', cosmetics: null, division_index: 3, rank_points: 10, rating: 1500, round: 5,
  phase: 'shop', placement: null, spectators: 0, started_at: '', mode: null, live_host: 'cf:x', ...o,
});

describe('the rail tabs, Prev / Next and the number keys', () => {
  const rows = [
    row('a', { round: 3 }), row('b', { round: 9 }), row('c', { round: 6, mode: 'casual' }), row('f2', { round: 2, status: st(2) }),
    row('duos:cf:t', { round: 4, mode: 'ranked_duos' }), row('versus:cf:v', { round: 7, mode: 'duel' }), row('done', { phase: 'end', round: 20 }),
  ];
  it('HOTTEST is the heat order (no finished games); RANKED, DUOS and FRIENDS filter it', () => {
    expect(railRows(rows, 'hottest', new Set()).map((r) => r.game_id)).toEqual(['f2', 'b', 'versus:cf:v', 'c', 'duos:cf:t', 'a']);
    expect(railRows(rows, 'ranked', new Set()).map((r) => r.game_id)).toEqual(['f2', 'b', 'a']);
    expect(railRows(rows, 'duos', new Set()).map((r) => r.game_id)).toEqual(['duos:cf:t']);
    // A friend's presence names a room by its reference (no prefix) and a lobby game by its id.
    expect(railRows(rows, 'friends', new Set(['a', 'cf:v'])).map((r) => r.game_id)).toEqual(['versus:cf:v', 'a']);
  });
  it('Prev / Next wrap around the tab; off the tab they start at its ends', () => {
    const order = railRows(rows, 'ranked', new Set());
    expect(stepGame(order, 'b', 1)?.game_id).toBe('a');
    expect(stepGame(order, 'a', 1)?.game_id).toBe('f2');
    expect(stepGame(order, 'f2', -1)?.game_id).toBe('a');
    expect(stepGame(order, 'zzz', 1)?.game_id).toBe('f2');
    expect(stepGame(order, 'zzz', -1)?.game_id).toBe('a');
    expect(stepGame([row('only')], 'only', 1)).toBeNull();
    expect(stepGame([], null, 1)).toBeNull();
  });
  it('1 to 9 jump to that tile; other keys do nothing', () => {
    const order = railRows(rows, 'hottest', new Set());
    expect(gameAtKey(order, '1')?.game_id).toBe('f2');
    expect(gameAtKey(order, '3')?.game_id).toBe('versus:cf:v');
    expect(gameAtKey(order, '9')).toBeNull();
    expect(gameAtKey(order, '0')).toBeNull();
    expect(gameAtKey(order, 'q')).toBeNull();
  });
});

describe('the theater geometry and the auto switches', () => {
  it('the rail is slim: sized with the height, at most 18% of the width, 240 to 460 px', () => {
    expect(theaterRailPx(1280, 720)).toBe(240);
    expect(theaterRailPx(1600, 900)).toBe(283);
    expect(theaterRailPx(2560, 1440)).toBe(453);
    expect(theaterRailPx(3840, 2160)).toBe(460);
  });
  it('Auto-follow goes to the featured game only when it differs; Jump to Final 2s only from a game not in one', () => {
    expect(autoFollowTarget(true, { gameId: 'x', since: 0 }, 'y')).toBe('x');
    expect(autoFollowTarget(true, { gameId: 'x', since: 0 }, 'x')).toBeNull();
    expect(autoFollowTarget(false, { gameId: 'x', since: 0 }, 'y')).toBeNull();
    const rows = [row('f2', { status: st(2) }), row('me')];
    expect(jumpFinal2Target(true, 'f2', rows[1]!, rows)).toBe('f2');
    expect(jumpFinal2Target(false, 'f2', rows[1]!, rows)).toBeNull();
    expect(jumpFinal2Target(true, 'f2', row('mine', { status: st(2) }), rows)).toBeNull(); // already watching a final two
    expect(jumpFinal2Target(true, 'gone', rows[1]!, rows)).toBeNull();
  });
});

describe('the theater reserves the rail and the game keeps the full height (R-SPECTATE-THEATER-02)', () => {
  afterEach(() => clearStageTheater());
  it('the game lays out beside the rail, as in a window that much narrower; off restores the whole window', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1600 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    installStage();
    applyStage();
    const full = stageFit();
    setStageTheater(300);
    expect(stageTheaterReserve()).toBe(300);
    const narrow = stageFit();
    // The same height on screen (no bar under the game): the layout height times the scale is the window's.
    expect(narrow.lh * narrow.s).toBeCloseTo(900, 3);
    // The width the game lays out in is the window less the rail.
    expect(narrow.lw * narrow.s).toBeCloseTo(1300, 3);
    expect(document.documentElement.hasAttribute('data-lv-theater')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--lvt-rail-l')).toBe(`${300 / narrow.s}px`);
    clearStageTheater();
    expect(stageTheaterReserve()).toBe(0);
    expect(stageFit().lw * stageFit().s).toBeCloseTo(full.lw * full.s, 3);
    expect(document.documentElement.hasAttribute('data-lv-theater')).toBe(false);
  });
});

// ── The watch-to-the-end reward after a switch ──────────────────────────────────────────────────────────────────────

const { useGame } = await import('../store');
const identity = await import('../identity');
const watchMod = await import('./liveWatch');
const endMod = await import('./spectatorEnd');
const cfMod = await import('./liveCf');
const flush = async (): Promise<void> => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

describe('switching games resets the watch-to-the-end rule (R-SPECTATE-SWITCH-01, R-PROG-SPECTATE-AETHER-01)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    identity.setIdentity({ userId: 'u-watcher', isAnonymous: true } as never);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(0); return 0; });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => {
    watchMod.leaveLiveGame(false);
    vi.useRealTimers(); vi.unstubAllGlobals(); identity.setIdentity(null);
    cfMod.setCfLiveSocketForTests(null);
    watchMod.setLiveWatchUrlForTests(null);
    watchMod.setLiveWatchRemoteForTests(null);
    endMod.resetSpectatorEndForTests();
  });
  it('after a switch the old game ending pays nothing and closes nothing; the new game is the one on the record', async () => {
    const a = fakeLiveObject('gA', { player: 'pA' });
    const b = fakeLiveObject('gB', { player: 'pB' });
    cfMod.setCfLiveSocketForTests((o) => (o.gameId === 'gA' ? a : b).make(o));
    watchMod.setLiveWatchUrlForTests(() => 'http://worker');
    watchMod.setLiveWatchRemoteForTests({ game: async () => null, seatRecordings: async () => [] });
    for (const [obj, name] of [[a, 'Ann'], [b, 'Bob']] as const) {
      const pub = obj.raw('publish');
      await pub.connect();
      await pub.request('listing', { name, hero: 'warden', round: 4, phase: 'shop' });
    }
    useGame.setState({ replaying: false, showTitle: true, showLiveGames: true });
    expect(await watchMod.watchLiveGame('gA', { live_host: 'cf:rev' })).toBe(true);
    expect(endMod.spectatorBeatTarget()).toEqual({ kind: 'lobby', target: 'gA' });
    // Switch: the same watch path. A's socket closes; B's record starts.
    expect(await watchMod.watchLiveGame('gB', { live_host: 'cf:rev' })).toBe(true);
    await flush();
    expect(endMod.spectatorBeatTarget()).toEqual({ kind: 'lobby', target: 'gB' });
    expect(a.stands()).toEqual([]); // I left A's stands
    // A ends: I am no longer in its stands, so no end reaches me and nothing settles for A.
    await a.raw('publish').request('end', { placement: 1 });
    await vi.advanceTimersByTimeAsync(10);
    await flush();
    expect(endMod.useSpectatorEnd.getState().notice).toBeNull();
    expect(watchMod.useLiveWatch.getState().game?.game_id).toBe('gB');
    // B ends: B's end is the one that settles.
    await b.raw('publish').request('end', { placement: 2 });
    await vi.advanceTimersByTimeAsync(10);
    await flush();
    expect(endMod.useSpectatorEnd.getState().notice).toMatchObject({ name: 'Bob', placement: 2 });
  });
});
