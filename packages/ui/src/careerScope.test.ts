import { describe, expect, it } from 'vitest';
import { careerAggregates, careerRunOf, heroCareers } from './careerData';
import { BEFORE, EVERY, EVERY_GAME, boardSetId, pickSeason, scopeOptions, scopeRuns } from './careerScope';

/** A CAREER BY SEASON AND LOCATION (owner 2026-12-22, R-SEASON-06). */
let id = 0;
const run = (set: string | null, placement: number, hero = 'warden') => careerRunOf({ id: ++id, hero_id: hero, wave: 10, placement, created_at: '2026-12-20T00:00:00Z', ...(set ? { set_id: set } : {}) });
const RUNS = [run('set8', 1), run('set9', 2), run('set7', 3, 'indy'), run('set5', 8), run('set2', 5), run(null, 4)];
const ids = (rs: { id: number | null }[]) => rs.map((r) => r.id);

describe('career season and location (R-SEASON-06)', () => {
  it('every game is the same array, so nothing on the page is counted twice or re-read', () => {
    expect(scopeRuns(RUNS, EVERY_GAME)).toBe(RUNS);
  });
  it('a season counts all of its places, a location one of them, and the numbers follow', () => {
    const s1 = scopeRuns(RUNS, { season: '1', place: EVERY });
    expect(ids(s1)).toEqual([1, 2, 3]);
    expect(careerAggregates(s1)).toMatchObject({ firsts: 1, avgPlacement: 2 });
    const sunken = scopeRuns(RUNS, { season: '1', place: 'The Sunken Archive' });
    expect(ids(sunken)).toEqual([1]);
    expect(heroCareers(sunken).map((h) => h.heroId)).toEqual(['warden']);
    expect(ids(scopeRuns(RUNS, { season: BEFORE, place: EVERY }))).toEqual([5]);
  });
  it('Cascades across every season is one location; within a season it is that season\'s', () => {
    expect(ids(scopeRuns(RUNS, { season: EVERY, place: 'Cascades' }))).toEqual([3, 4]);
    expect(ids(scopeRuns(RUNS, { season: '0', place: 'Cascades' }))).toEqual([4]);
  });
  it('offers only what the player has played, newest season first, places following the season', () => {
    expect(scopeOptions(RUNS, EVERY_GAME)).toEqual({
      seasons: [{ value: EVERY, label: 'All seasons' }, { value: '1', label: 'Season 1' }, { value: '0', label: 'Season 0' }, { value: BEFORE, label: 'Before Season 0' }],
      places: [{ value: EVERY, label: 'All locations' }, ...['The Outskirts', 'Cascades', 'The Sunken Archive', 'The Emberforge'].map((v) => ({ value: v, label: v }))],
    });
    expect(scopeOptions(RUNS, { season: '0', place: EVERY })!.places.map((p) => p.label)).toEqual(['All locations', 'Cascades']);
    expect(scopeOptions([run('set5', 1), run('set5', 2)], EVERY_GAME)).toBeNull(); // nothing to choose
  });
  it('changing season keeps the location only when it was played there', () => {
    expect(pickSeason(RUNS, { season: '1', place: 'Cascades' }, '0')).toEqual({ season: '0', place: 'Cascades' });
    expect(pickSeason(RUNS, { season: '1', place: 'The Emberforge' }, '0')).toEqual({ season: '0', place: EVERY });
  });
  it('reads the set off the board, a board from before sets being Set 1, and an unknown one as none', () => {
    expect(careerRunOf({ entry: { board: { minions: [], setId: 'set9' } } }).setId).toBe('set9');
    expect(careerRunOf({ entry: { board: { minions: [] } } }).setId).toBe('set1');
    expect(run('set99', 1).setId).toBeNull();
    expect(boardSetId({ setId: 'set8' })).toBe('set8');
    expect(boardSetId(null)).toBeNull();
  });
});
