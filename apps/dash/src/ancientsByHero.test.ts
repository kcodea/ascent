import { describe, expect, it } from 'vitest';
import { DEFAULT_ANC_SORT, PAIR_MIN, ancientGrid, cellLow, cellOf, nextAncSort, renderAncientsByHero, renderHeroAncients, sortHeroes } from './ancientsByHero';
import { DEFAULT_FILTER, defaultSort, renderBalance } from './balance';
import type { Ctx } from './sections';
import type { AncientsData, BalanceData } from './types';

/** Ancient picks by hero (owner 2026-12-01): the grid's numbers, its sort, its dim cells, and the Heroes-tab row. */
const data: AncientsData = {
  tz: 'UTC', from: '2026-11-01', to: '2026-12-01', mode: 'ranked', set: 'set2', runs: 30, withOffer: 24, withPick: 28,
  heroes: [
    { id: 'warden', runs: 20, offers: 16, players: 6, picked: 19, avg: 4, top4: 0.5 },
    { id: 'indy', runs: 10, offers: 8, players: 4, picked: 9, avg: 3, top4: 0.6 },
  ],
  pairs: [
    // [hero, ancient, offered, takenWhenOffered, pickedRuns, pickedPlayers, pickedAvg, pickedTop4]
    ['warden', 'war', 10, 8, 9, 4, 3, 0.7],
    ['warden', 'time', 6, 1, 2, 2, 6, 0],
    ['indy', 'war', 4, 1, 1, 1, 2, 1],
    ['indy', 'bonds', 6, 6, 7, 3, 3.5, 0.6],
  ],
};
const names = { runes: {}, ancients: { war: { name: 'Ancient of War', art: null }, time: { name: 'Ancient of Time', art: null }, bonds: { name: 'Ancient of Bonds', art: null }, fortune: { name: 'Ancient of Fortune', art: null } }, achievements: {}, cosmetics: {}, titles: {} } as unknown as Ctx['names'];
const ctx: Ctx = { game: null, names, heroCell: (id) => `<b>${id}</b>`, tribeCell: (id) => id, img: (s) => `<img src="${s}">`, chartWidth: 900 };

describe('the grid', () => {
  const g = ancientGrid(data, ['war', 'time', 'bonds', 'fortune'], 4.5);
  it('lists every roster Ancient (in roster order) and every hero, most runs first', () => {
    expect(g.ancients).toEqual(['war', 'time', 'bonds', 'fortune']);
    expect(g.heroes.map((h) => h.id)).toEqual(['warden', 'indy']);
  });
  it('a cell: taken when offered, the picked runs\' place, against the hero\'s own average and the field', () => {
    const c = cellOf(g.heroes[0]!, 'war');
    expect(c.pick).toBe(0.8);
    expect(c.vsHero).toBe(1); // warden averages 4 with any Ancient, 3 with War: one place higher
    expect(c.vsField).toBe(1.5);
    expect(cellOf(g.heroes[0]!, 'fortune')).toMatchObject({ offered: 0, n: 0, pick: null, vsHero: null });
  });
  it('totals per Ancient add every hero', () => {
    expect(g.totals.war).toEqual({ offered: 14, took: 9, n: 10 });
  });
  it(`dims a rate under ${PAIR_MIN} offers and a place under ${PAIR_MIN} picks`, () => {
    expect(cellLow(cellOf(g.heroes[0]!, 'war'), 'pick')).toBe(false);
    expect(cellLow(cellOf(g.heroes[1]!, 'war'), 'pick')).toBe(true); // 4 offers
    expect(cellLow(cellOf(g.heroes[0]!, 'time'), 'avg')).toBe(true); // 2 picks
  });
});

describe('sorting', () => {
  const g = ancientGrid(data, ['war', 'bonds'], 4.5);
  it('by an Ancient column, under the metric, dim cells below the readable ones', () => {
    // pick rate on War: warden 80% (readable), indy 25% (4 offers, dim) -> warden first either way
    expect(sortHeroes(g, { metric: 'pick', sort: 'war', dir: -1 }, (id) => id).map((h) => h.id)).toEqual(['warden', 'indy']);
    expect(sortHeroes(g, { metric: 'pick', sort: 'war', dir: 1 }, (id) => id).map((h) => h.id)).toEqual(['warden', 'indy']);
    // Bonds: only indy has it, warden has nothing to show and sorts last
    expect(sortHeroes(g, { metric: 'avg', sort: 'bonds', dir: 1 }, (id) => id).map((h) => h.id)).toEqual(['indy', 'warden']);
  });
  it('first click: places low first, rates high first; the same column reverses', () => {
    expect(nextAncSort({ ...DEFAULT_ANC_SORT, metric: 'avg' }, 'war')).toMatchObject({ sort: 'war', dir: 1 });
    expect(nextAncSort({ ...DEFAULT_ANC_SORT, metric: 'pick' }, 'war')).toMatchObject({ sort: 'war', dir: -1 });
    expect(nextAncSort({ ...DEFAULT_ANC_SORT, sort: 'war', dir: -1 }, 'war')).toMatchObject({ dir: 1 });
    expect(nextAncSort(DEFAULT_ANC_SORT, 'name')).toMatchObject({ sort: 'name', dir: 1 });
  });
});

describe('render', () => {
  it('the grid: the three readings as big buttons, the note on offers, a dim class under the minimum', () => {
    const html = renderAncientsByHero(data, ctx, DEFAULT_ANC_SORT, 4.5);
    expect(html).toContain('data-ametric="pick" aria-pressed="true"');
    expect(html).toContain('data-ametric="vsHero"');
    expect(html).toContain('Offers are recorded since 19 Nov; 24 of 30 runs here have one.');
    expect(html).toContain('<b>80.0%</b>');
    expect(html).toContain('dk-acell low');
    expect(html).toContain('not offered');
    expect(html.replace(/<[^>]*>/g, '')).not.toMatch(/—|--/); // house style: no em dash or "--" in the text
    expect(html).not.toMatch(/ title=/); // no native tooltips
  });
  it('the gap reading tints by the sign', () => {
    const html = renderAncientsByHero(data, ctx, { ...DEFAULT_ANC_SORT, metric: 'vsHero' }, 4.5);
    expect(html).toContain('dk-acell gap pos');
    expect(html).toContain('<b>+1.00</b>');
  });
  it('says so when the read is missing or empty, and never throws', () => {
    expect(renderAncientsByHero(null, ctx, DEFAULT_ANC_SORT, 4.5)).toContain('not available yet');
    expect(renderAncientsByHero({ ...data, heroes: [], pairs: [] }, ctx, DEFAULT_ANC_SORT, 4.5)).toContain('No run reached the Ancient awakening');
  });
  it('a Heroes-tab row opens its hero\'s Ancients under it', () => {
    expect(renderHeroAncients(data, 'indy', ctx, 4.5, 6)).toContain('taken 6 of 6 offers');
    const b: BalanceData = { tz: 'UTC', from: '2026-11-01', to: '2026-12-01', trendBucket: 'week', mode: 'ranked', set: 'set2', games: 30, runs: 30,
      field: { n: 30, avg: 4.5, var: 5, top4: 0.5 }, trends: { hero: [{ id: 'indy', games: 10, avgPlacement: 3, top4Rate: 0.6, series: [] }] }, items: {} };
    const html = renderBalance(b, ctx, { ...DEFAULT_FILTER, view: 'heroes', ...defaultSort('heroes') }, { set: 'set2', liveSet: 'set2', ancients: data, ancSort: DEFAULT_ANC_SORT, openHero: 'indy' });
    expect(html).toContain('data-hhero="indy" aria-expanded="true"');
    expect(html).toContain('dk-heroanc');
    const anc = renderBalance(b, ctx, { ...DEFAULT_FILTER, view: 'ancients', ...defaultSort('ancients') }, { set: 'set2', liveSet: 'set2', ancients: data, ancSort: DEFAULT_ANC_SORT, openHero: null });
    expect(anc).toContain('Ancient picks by hero');
  });
});
