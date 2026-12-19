/**
 * THE AUTO-DIRECTOR AND THE NEW MOMENTS (R-SPECTATE-DIRECTOR-01, R-SPECTATE-POPUPS-02): the focus scoring and its
 * anti-flicker hold, the optional status fields (an older sender omits them and nothing breaks), the live extras built
 * from run state, APM sampling, and the rune / Ancient / tier / streak moments.
 */
import { describe, expect, it } from 'vitest';
import type { LiveGameRow } from './liveRemote';
import { byDirector, detectEvents, DIRECTOR_DEFAULT, DIRECTOR_HOLD_MS, directorScores, pickDirected, tagOf, watchNextOf, type DirectorFocus } from './liveRoom';
import { liveRoomExtras, parseGameStatus, roundApm } from '../friends/gameStatus';
import { apmNow, resetApmForTests } from './livePublisher';
import { momentDetail } from './liveRoomText';

const st = (o: Record<string, unknown> = {}) => ({ v: 1, mode: 'ranked', hero: null, round: 5, phase: 'shop', health: 20, armor: 0, tier: 3, place: null, vs: null, ...o });
const row = (id: string, o: Partial<LiveGameRow> = {}): LiveGameRow => ({
  game_id: id, display_name: id, hero_id: 'h', cosmetics: null, division_index: 3, rank_points: 10, rating: 1500, round: 5,
  phase: 'shop', placement: null, spectators: 0, started_at: '', mode: null, live_host: 'cf:x', ...o,
});
const F = (o: Partial<DirectorFocus>): DirectorFocus => ({ ...DIRECTOR_DEFAULT, ...o });

describe('the auto-director scores the chosen focuses', () => {
  const rows = [
    row('busy', { status: st({ apm: 40, gold: 30, power: 50, health: 25 }) }),
    row('rich', { status: st({ apm: 10, gold: 90, power: 60, health: 18 }), phase: 'combat' }),
    row('big', { status: st({ apm: 20, gold: 40, power: 200, health: 4 }), spectators: 9 }),
    row('old', { status: st() }), // an older client: no apm, gold or power
    row('done', { phase: 'end', status: st({ apm: 99 }) }),
  ];
  it('no focus = the heat order (as before)', () => {
    expect(byDirector(rows, DIRECTOR_DEFAULT).map((r) => r.game_id)).toEqual(['big', 'busy', 'old', 'rich']);
  });
  it('each focus ranks by its own value, relative to the best live game; an older client scores 0', () => {
    expect(byDirector(rows, F({ action: true }))[0]!.game_id).toBe('busy');
    expect(byDirector(rows, F({ gold: true }))[0]!.game_id).toBe('rich');
    expect(byDirector(rows, F({ power: true }))[0]!.game_id).toBe('big');
    expect(byDirector(rows, F({ close: true }))[0]!.game_id).toBe('big');
    expect(byDirector(rows, F({ watched: true }))[0]!.game_id).toBe('big');
    expect(byDirector(rows, F({ phase: 'fight' }))[0]!.game_id).toBe('rich');
    const sc = directorScores(rows, F({ action: true, gold: true }));
    expect(sc.get('busy')).toBeCloseTo(1 + 30 / 90, 6);
    expect(sc.get('old')).toBe(0);
    expect(sc.has('done')).toBe(false); // a finished game is never directed
  });
  it('focuses add up; a tie falls to the heat order, then the game id', () => {
    // busy: 1 (apm) + 0.25 (power); big: 0.5 (apm) + 1 (power) -> big.
    expect(byDirector(rows, F({ action: true, power: true }))[0]!.game_id).toBe('big');
    const twins = [row('b', { status: st({ gold: 10 }) }), row('a', { status: st({ gold: 10 }) })];
    expect(byDirector(twins, F({ gold: true })).map((r) => r.game_id)).toEqual(['a', 'b']);
  });
  it('the pick is held for the dwell time (anti-flicker); a gone or ended game is left at once', () => {
    const f = F({ gold: true });
    const p0 = pickDirected(rows, f, null, 0)!;
    expect(p0).toEqual({ gameId: 'rich', since: 0 });
    // Another game takes the lead: still held until the dwell has passed.
    const lead = [...rows.filter((r) => r.game_id !== 'rich'), row('rich', { status: st({ gold: 1 }) })];
    expect(pickDirected(lead, f, p0, DIRECTOR_HOLD_MS - 1)).toBe(p0);
    expect(pickDirected(lead, f, p0, DIRECTOR_HOLD_MS)!.gameId).toBe('big');
    expect(pickDirected(rows.filter((r) => r.game_id !== 'rich'), f, p0, 5)!.gameId).toBe('big');
    // A full game is skipped.
    expect(pickDirected(rows, f, null, 0, (r) => r.game_id === 'rich')!.gameId).toBe('big');
  });
  it('watch next follows the focuses when Auto-follow has any', () => {
    expect(watchNextOf(rows, null, 'big', F({ power: true }))!.game_id).toBe('rich');
    expect(watchNextOf(rows, null, 'big', DIRECTOR_DEFAULT)!.game_id).toBe('busy');
  });
});

describe('the optional status fields', () => {
  it('are kept when sent, dropped when wrong, absent from an older sender', () => {
    const s = parseGameStatus(st({ apm: 35, gold: 120, power: 640, runes: 2, rune: 'rune_a', ancient: 'war', streak: 3 }))!;
    expect(s).toMatchObject({ apm: 35, gold: 120, power: 640, runes: 2, rune: 'rune_a', ancient: 'war', streak: 3 });
    const bad = parseGameStatus(st({ apm: -4, gold: 'x', power: 1e12, runes: 500, rune: 7, ancient: '', streak: null }))!;
    for (const k of ['apm', 'gold', 'power', 'runes', 'rune', 'ancient', 'streak']) expect(k in bad).toBe(false);
    const old = parseGameStatus(st())!;
    for (const k of ['apm', 'gold', 'power', 'runes', 'rune', 'ancient', 'streak']) expect(k in old).toBe(false);
  });
  it('are built cheaply from run state (APM rounded to 5; nothing sent that is zero or absent)', () => {
    expect(liveRoomExtras({
      goldSpent: 57, board: [{ attack: 3, health: 4 }, { attack: 10, health: 12 }], ownedRunes: ['r1', 'r2'], ancients: { picked: 'war' },
      history: ['lose', 'win', 'win', 'win'],
    }, 23)).toEqual({ apm: 25, gold: 57, power: 29, runes: 2, rune: 'r2', ancient: 'war', streak: 3 });
    expect(liveRoomExtras({ goldSpent: 0, board: [], history: ['win', 'lose'] }, null)).toEqual({});
    expect(roundApm(1234)).toBe(995);
  });
  it('APM is accepted actions per minute over the last few minutes (null until 20 s of samples)', () => {
    resetApmForTests();
    expect(apmNow('g', 0, 0)).toBeNull();
    expect(apmNow('g', 5, 15_000)).toBeNull();
    expect(apmNow('g', 20, 60_000)).toBeCloseTo(20, 6);
    // A new game starts its own samples.
    expect(apmNow('h', 100, 61_000)).toBeNull();
  });
});

describe('the new moments (all from listing deltas)', () => {
  const prev = new Map([
    ['r', row('r', { status: st({ runes: 1, rune: 'a' }) })],
    ['n', row('n', { status: st() })],
    ['t', row('t', { status: st({ tier: 5 }) })],
    ['s', row('s', { status: st({ streak: 2 }) })],
    ['o', row('o', { status: st({ tier: 4 }) })],
  ]);
  it('a rune or an Ancient picked, Tier 6 or 7 reached, a 3 / 5 / 7 win streak', () => {
    const next = [
      row('r', { status: st({ runes: 2, rune: 'b' }) }),
      row('n', { status: st({ ancient: 'war' }) }),
      row('t', { status: st({ tier: 6 }) }),
      row('s', { status: st({ streak: 3 }) }),
      row('o', { status: st({ tier: 5 }) }),
    ];
    expect(detectEvents(prev, next, 9)).toEqual([
      { kind: 'rune', gameId: 'r', at: 9, rune: 'b' },
      { kind: 'ancient', gameId: 'n', at: 9, ancient: 'war' },
      { kind: 'tier', gameId: 't', at: 9, tier: 6 },
      { kind: 'streak', gameId: 's', at: 9, streak: 3 },
    ]);
  });
  it('an older sender (no fields) raises none of them; a 4-win streak is not a moment', () => {
    const p = new Map([['x', row('x', { status: st() })], ['y', row('y', { status: st({ streak: 3 }) })]]);
    expect(detectEvents(p, [row('x', { status: st() }), row('y', { status: st({ streak: 4 }) })], 1)).toEqual([]);
  });
  it('a tile wears the new tags, never the friend one; the pop-up names what was picked', () => {
    expect(tagOf(row('r'), [{ kind: 'rune', gameId: 'r', at: 0, rune: 'b' }], 1)).toBe('rune');
    expect(tagOf(row('q'), [{ kind: 'friend', gameId: 'q', at: 0 }], 1)).toBeNull();
    const names = { rune: (id: string) => (id === 'b' ? 'Rune of Bees' : null), ancient: () => null };
    expect(momentDetail({ kind: 'rune', rune: 'b' }, row('r'), names)).toBe('Rune of Bees');
    expect(momentDetail({ kind: 'ancient', ancient: 'zz' }, row('r'), names)).toBe('R5 · Shop');
    expect(momentDetail({ kind: 'streak', streak: 5 }, row('r'), names)).toBe('5 wins in a row');
    expect(momentDetail({ kind: 'tier', tier: 7 }, row('r'), names)).toBe('Tier 7');
  });
});
