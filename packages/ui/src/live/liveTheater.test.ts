// @vitest-environment jsdom
/**
 * THE THEATER (R-SPECTATE-THEATER-01, R-SPECTATE-LIVERAIL-01, R-SPECTATE-SWITCH-01): the rail's tab order, Prev / Next and
 * the number keys, the geometry, the auto-switch decisions, the stage's theater scale keeping the coordinate rule, and
 * the watch-to-the-end reward after a switch (the old game's end no longer counts; the new game's does).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveGameRow } from './liveRemote';
import { autoFollowTarget, gameAtKey, jumpFinal2Target, railRows, stepGame, theaterBox } from './liveTheaterLogic';
import { clearStageTheater, onStageChange, setStageTheater, stageScale, stageTheaterScale, THEATER_EASE_MS, THEATER_SETTLE_MS, toStage } from '../stage';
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
  it('the game shrinks just enough for the rail and the strip', () => {
    // Layout px: every window lays out at 1920 x 1080 or more (stage.ts), so a 1280 x 720 window gets this too.
    const b = theaterBox(1920, 1080);
    expect(b.k).toBeCloseTo(0.8281, 3);
    expect(b.rail).toBe(330);
    expect(b.strip).toBe(186);
    // The game keeps 16:9 (one uniform scale) and the rail grows with the layout's height.
    const big = theaterBox(2560, 1440);
    expect(big.rail).toBeGreaterThanOrEqual(430);
    expect(big.k).toBeGreaterThan(0.8);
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

describe('the stage keeps its coordinate rule in the theater', () => {
  afterEach(() => clearStageTheater());
  it('toStage divides by the theater scale too (origin stays top-left); off restores it', () => {
    const s0 = stageScale();
    setStageTheater(0.8);
    expect(stageTheaterScale()).toBe(0.8);
    expect(stageScale()).toBeCloseTo(s0 * 0.8, 6);
    expect(toStage(400)).toBeCloseTo(400 / (s0 * 0.8), 6);
    expect(document.documentElement.hasAttribute('data-lv-theater')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--lvt-k')).toBe('0.8');
    setStageTheater(1); // the rail hidden: full size, the attribute kept for the eased return
    expect(stageScale()).toBe(s0);
    clearStageTheater();
    expect(document.documentElement.hasAttribute('data-lv-theater')).toBe(false);
  });
  it('the stage is heard again once the eased scale settles, so a layer measured on a change reads the stage at rest (R-SPECTATE-THEATER-02)', () => {
    vi.useFakeTimers();
    try {
      const heard: number[] = [];
      const off = onStageChange((f) => heard.push(f.s));
      const s0 = stageScale();
      setStageTheater(0.8);
      // Once at once (mid-ease: a rect read now is still at the old size) ...
      expect(heard).toHaveLength(1);
      vi.advanceTimersByTime(THEATER_EASE_MS - 1);
      expect(heard).toHaveLength(1);
      // ... and once more after the ease, with the same fit.
      vi.advanceTimersByTime(THEATER_SETTLE_MS - THEATER_EASE_MS + 1);
      expect(heard).toHaveLength(2);
      expect(heard[1]).toBeCloseTo(s0 * 0.8, 6);
      // Closing the theater settles too; a quick open-close-open is heard once more at the end, not per change.
      clearStageTheater();
      setStageTheater(0.8);
      vi.advanceTimersByTime(THEATER_SETTLE_MS + 1);
      expect(heard).toHaveLength(5);
      // The ease's own end is heard too (exact even when a slow first frame delays the transition's start).
      const end = new Event('transitionend');
      Object.defineProperty(end, 'propertyName', { value: 'scale' });
      document.getElementById('stage')!.dispatchEvent(end);
      expect(heard).toHaveLength(6);
      off();
    } finally {
      vi.useRealTimers();
    }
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
