import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTER, EVIDENCE_GATES, SORT_DIR, WELCH_MIN_N, defaultSort, evidenceOf, itemOf, matchesQuery, nextSort, renderBalance, rollupNote, rosterFor, rowsFor, trendRowsFor, verdictOf, welch, type CardMeta, type Item } from './balance';
import { fixtureBalance } from './fixture2';
import type { Ctx } from './sections';
import type { BalanceData, BalanceRow, GameData, GameNames, TrendItem } from './types';

/**
 * The dev balance view keeps the in-game Balance Report's honesty (owner ruling 2026-09-22): equal-access comparisons,
 * the report's evidence gates (10 a side + 3 players = Candidate, 20 + 5 = Supported), Welch only from 5 a side, and the
 * v2 wording ("1.1 better" / "0.6 worse" / "no clear difference" / "insufficient comparable data").
 */
const item = (o: Partial<Item>): Item => ({
  id: 'x', seen: 0, taken: 0, takenPlayers: 0, takenAvg: null, takenVar: null, takenTop4: null, passed: 0, passedPlayers: 0, passedAvg: null, passedVar: null,
  finalN: 0, finalAvg: null, finalGolden: 0, series: [], ...o,
});

describe('the report gates and words', () => {
  it('keeps the report thresholds', () => {
    expect(WELCH_MIN_N).toBe(5);
    expect(EVIDENCE_GATES).toEqual({ candidate: { n: 10, players: 3 }, supported: { n: 20, players: 5 } });
  });
  it('evidence needs the runs AND the players on both sides', () => {
    expect(evidenceOf({ taken: 30, passed: 30, takenPlayers: 6, passedPlayers: 6 })).toBe('supported');
    expect(evidenceOf({ taken: 30, passed: 30, takenPlayers: 2, passedPlayers: 9 })).toBe('insufficient');
    expect(evidenceOf({ taken: 12, passed: 40, takenPlayers: 4, passedPlayers: 9 })).toBe('candidate');
  });
  it('Welch: none under 5 a side; positive = takers finished higher', () => {
    expect(welch(item({ taken: 4, passed: 50, takenAvg: 3, passedAvg: 5 }))).toBeNull();
    const w = welch(item({ taken: 40, passed: 40, takenAvg: 3, passedAvg: 5, takenVar: 4, passedVar: 4 }))!;
    expect(w.diff).toBe(2);
    expect(w.lo).toBeGreaterThan(0);
  });
  it('words: better / worse only with evidence and an interval clear of zero', () => {
    const strong = { taken: 40, passed: 40, takenPlayers: 8, passedPlayers: 8, takenVar: 4, passedVar: 4 };
    expect(verdictOf(item({ ...strong, takenAvg: 3.9, passedAvg: 5 })).text).toBe('1.1 better');
    expect(verdictOf(item({ ...strong, takenAvg: 5.6, passedAvg: 5 })).text).toBe('no clear difference'); // the interval (±0.88) crosses zero
    expect(verdictOf(item({ ...strong, takenVar: 1, passedVar: 1, takenAvg: 5.6, passedAvg: 5 })).text).toBe('0.6 worse');
    expect(verdictOf(item({ ...strong, takenAvg: 4.9, passedAvg: 5 })).text).toBe('no clear difference');
    expect(verdictOf(item({ ...strong, takenPlayers: 1, takenAvg: 2, passedAvg: 6 })).text).toBe('no clear difference'); // one player is not evidence
    expect(verdictOf(item({ taken: 9, passed: 0, takenAvg: 2 })).text).toBe('insufficient comparable data');
  });
});

const cards: Record<string, CardMeta> = {
  m1: { name: 'Alpha', tier: 1, tribe: 'kobold', spell: false, art: null },
  m2: { name: 'Beta', tier: 3, tribe: 'dragon', tribe2: 'kobold', spell: false, art: null },
  s1: { name: 'Zap', tier: 2, tribe: 'neutral', spell: true, art: null },
};
const r = (id: string, taken: number, passed: number, avg = 4): BalanceRow => [id, taken + passed, taken, 3, avg, 4, 0.5, passed, 3, 4.5, 4, 2, 4, 0, null];
const data = (): BalanceData => ({
  tz: 'UTC', from: '2026-11-01', to: '2026-11-22', trendBucket: 'week', mode: 'ranked', set: null, games: 10, runs: 10,
  field: { n: 10, avg: 4.5, var: 5, top4: 0.5 }, trends: {}, items: { card: [r('m1', 30, 20, 3), r('m2', 8, 4), r('s1', 12, 12), r('gone', 40, 1)], rune: [r('rune_a', 15, 30)] },
});

describe('rowsFor', () => {
  it('splits minions from spells, filters tribe / tier / sample / set, and sorts', () => {
    const f = { ...DEFAULT_FILTER, min: 1 };
    expect(rowsFor(data(), f, cards, null).map((i) => i.id)).toEqual(['gone', 'm1', 'm2']); // an unknown id shows only with no set chosen
    expect(rowsFor(data(), { ...f, view: 'spells' }, cards, null).map((i) => i.id)).toEqual(['s1']);
    expect(rowsFor(data(), { ...f, tribe: 'kobold' }, cards, ['m1', 'm2']).map((i) => i.id)).toEqual(['m1', 'm2']); // tribe2 counts
    expect(rowsFor(data(), { ...f, tier: 3 }, cards, ['m1', 'm2']).map((i) => i.id)).toEqual(['m2']);
    expect(rowsFor(data(), { ...f, min: 20 }, cards, ['m1', 'm2']).map((i) => i.id)).toEqual(['m1']);
    expect(rowsFor(data(), { ...f, sort: 'name', dir: 1 }, cards, ['m1', 'm2']).map((i) => i.id)).toEqual(['m1', 'm2']);
    expect(rowsFor(data(), { ...f, view: 'runes' }, cards, null).map((i) => i.id)).toEqual(['rune_a']);
  });
  it('decodes the compact row', () => {
    expect(itemOf(['m1', 10, 6, 3, 3.5, 4, 0.5, 4, 2, 5, 4, 2, 3, 1, [['2026-11-17', 6, 3.5]]])).toMatchObject({ id: 'm1', taken: 6, passed: 4, finalGolden: 1, series: [{ t: '2026-11-17', games: 6, avgPlacement: 3.5 }] });
  });
});

describe('renderBalance', () => {
  const ctx: Ctx = { game: null, names: { runes: {}, ancients: {}, achievements: {}, cosmetics: {}, titles: {}, cards, setCards: { set2: ['m1', 'm2', 's1'] }, sets: { set2: { name: 'Set 2', enabled: true } } },
    heroCell: (id) => id, tribeCell: (id) => id, img: (s) => `<img src="${s}">`, chartWidth: 900 };
  it('says plainly it is association, not causation, with honest labels and no inline styles', () => {
    for (const view of ['heroes', 'tribes', 'ancients', 'minions', 'spells', 'runes'] as const) {
      const html = renderBalance(fixtureBalance({ from: '2026-11-01', to: '2026-11-22' }, new Date('2026-11-22T12:00:00Z'), { heroes: ['warden'], tribes: ['kobold'], runes: ['rune_a'], ancients: ['death'], achievements: [], cosmetics: [], titles: [], cards: ['m1', 'm2', 's1'] }),
        ctx, { ...DEFAULT_FILTER, view, min: 1 }, { set: 'set2', liveSet: 'set2' });
      expect(html, view).toContain('Association, not causation.');
      expect(html, view).not.toMatch(/\sstyle=/);
      expect(html, view).not.toMatch(/win rate|impact/i);
    }
  });
  it('labels the card comparison as a raw association at equal access and marks thin evidence', () => {
    const html = renderBalance(data(), ctx, { ...DEFAULT_FILTER, min: 1 }, { set: '', liveSet: 'set2' });
    expect(html).toContain('Raw association at equal access');
    expect(html).toContain('Insufficient evidence');
    expect(html).toContain('On final board');
  });
});

describe('rollupNote (cards + runes come from the nightly, one-day-at-a-time rollup)', () => {
  const v = { view: 'minions' as const };
  it('says when nothing is rolled up yet, and when the history is still filling', () => {
    expect(rollupNote({ rolledThrough: null, rolledFrom: null, to: '2026-11-22' }, v)).toContain('Only today shows');
    expect(rollupNote({ rolledThrough: '2026-10-01', rolledFrom: '2026-09-18', to: '2026-11-22' }, v)).toContain('covers 2026-09-18 to 2026-10-01');
  });
  it('is silent once caught up, and on the Career views', () => {
    expect(rollupNote({ rolledThrough: '2026-11-21', rolledFrom: '2026-01-01', to: '2026-11-22' }, v)).toBe('');
    expect(rollupNote({ rolledThrough: null, rolledFrom: null, to: '2026-11-22' }, { view: 'heroes' })).toBe('');
  });
});

// Owner 2026-11-30: "i cant see all heroes here and i want to be able to sort by the different columns".
describe('every hero, tribe and Ancient is listed', () => {
  const t = (id: string, games: number, avg: number, series: Array<[string, number]> = []): TrendItem =>
    ({ id, games, avgPlacement: avg, top4Rate: 1 - (avg - 1) / 7, series: series.map(([d, a]) => ({ t: d, games: 5, avgPlacement: a, top4Rate: 0.5 })) });
  const names = { runes: {}, ancients: { death: { name: 'Ancient of Death', art: null }, war: { name: 'Ancient of War', art: null } }, achievements: {}, cosmetics: {}, titles: {},
    setHeroes: { set1: ['indy', 'warden'], set2: ['warden', 'keshi', 'myra'] }, setTribes: { set1: ['beast', 'mech'], set2: ['kobold', 'beast'] }, allHeroes: ['indy', 'warden', 'keshi', 'myra', 'fi'] } as GameNames;
  const game = { setId: 'set2', activeTribes: ['kobold'], activeHeroes: ['warden'] } as unknown as GameData;
  const byGames = { sort: 'games', dir: -1 };
  it('the roster: the set playable heroes and tribes, every lobby hero for All sets, every Ancient', () => {
    expect(rosterFor('hero', names, game, 'set2')).toEqual(['warden', 'keshi', 'myra']);
    expect(rosterFor('hero', names, game, '')).toEqual(['indy', 'warden', 'keshi', 'myra', 'fi']);
    expect(rosterFor('tribe', names, game, '')).toEqual(['beast', 'mech', 'kobold']);
    expect(rosterFor('ancient', names, game, 'set2')).toEqual(['death', 'war']);
    expect(rosterFor('hero', null, game, 'set2')).toEqual(['warden']); // before the long names load: the live set
  });
  it('adds a zero row for every roster hero with no game, keeps an off-roster hero with games, and never caps', () => {
    const many = Array.from({ length: 30 }, (_, i) => t(`h${String(i).padStart(2, '0')}`, 40 - i, 4));
    const rows = trendRowsFor([...many, t('archived_one', 3, 2)], ['warden', 'keshi', 'h00'], byGames, 4.5, (id) => id);
    expect(rows).toHaveLength(33); // 30 + the archived hero + warden + keshi (h00 is not doubled)
    expect(rows.slice(-2).map((r) => [r.id, r.games, r.avgPlacement])).toEqual([['keshi', 0, null], ['warden', 0, null]]);
    expect(rows.find((r) => r.id === 'archived_one')).toBeTruthy();
  });
  it('renders the zero rows dimmed with no fake numbers', () => {
    const ctx: Ctx = { game, names, heroCell: (id) => `<b>${id}</b>`, tribeCell: (id) => id, img: (s) => `<img src="${s}">`, chartWidth: 900 };
    const b: BalanceData = { tz: 'UTC', from: '2026-11-01', to: '2026-11-22', trendBucket: 'week', mode: 'ranked', set: 'set2', games: 30, runs: 30,
      field: { n: 30, avg: 4.5, var: 5, top4: 0.5 }, trends: { hero: [t('warden', 30, 4, [['2026-11-17', 4]])] }, items: {} };
    const html = renderBalance(b, ctx, { ...DEFAULT_FILTER, view: 'heroes', ...defaultSort('heroes') }, { set: 'set2', liveSet: 'set2' });
    for (const id of ['warden', 'keshi', 'myra']) expect(html).toContain(`<b>${id}</b>`);
    expect(html.match(/<tr class="low">/g)).toHaveLength(2); // keshi + myra: no games, dimmed
    expect(html).toContain('no games in this range');
    expect(html).toContain('aria-sort="descending"><button type="button" data-bsort="games">');
  });
});

describe('sorting by any column', () => {
  const t = (id: string, games: number, avg: number, latest?: number): TrendItem =>
    ({ id, games, avgPlacement: avg, top4Rate: (8 - avg) / 7, series: latest == null ? [] : [{ t: '2026-11-10', games: 5, avgPlacement: 4, top4Rate: 0.5 }, { t: '2026-11-17', games: 5, avgPlacement: latest, top4Rate: 0.5 }] });
  const rows = [t('a', 50, 4.2, 5), t('b', 30, 3.6, 3), t('c', 2, 1.0, 1), t('d', 80, 5.1, 4)];
  const order = (sort: string, dir: number, roster: string[] = []) => trendRowsFor(rows, roster, { sort, dir }, 4.5, (id) => id.toUpperCase()).map((r) => r.id);
  it('natural first-click directions: counts and rates high first, places low first, names A to Z', () => {
    expect(SORT_DIR).toMatchObject({ games: -1, avg: 1, vs: -1, top4: -1, name: 1, taken: -1, takenAvg: 1, passedAvg: 1, diff: -1, pick: -1, trend: 1 });
    expect(nextSort({ sort: 'games', dir: -1 }, 'avg')).toEqual({ sort: 'avg', dir: 1 });
    expect(nextSort({ sort: 'avg', dir: 1 }, 'avg')).toEqual({ sort: 'avg', dir: -1 }); // a second click reverses
    expect(defaultSort('heroes')).toEqual({ sort: 'games', dir: -1 });
    expect(defaultSort('runes')).toEqual({ sort: 'taken', dir: -1 });
  });
  it('count and name sorts mix dimmed rows in; place and rate sorts keep them below', () => {
    expect(order('games', -1)).toEqual(['d', 'a', 'b', 'c']); // the default load order: most games first
    expect(order('name', 1)).toEqual(['a', 'b', 'c', 'd']);
    expect(order('name', -1)).toEqual(['d', 'c', 'b', 'a']);
    expect(order('avg', 1)).toEqual(['b', 'a', 'd', 'c']); // c (2 games, all 1st) stays under the confident rows
    expect(order('avg', -1)).toEqual(['d', 'a', 'b', 'c']);
    expect(order('vs', -1)).toEqual(['b', 'a', 'd', 'c']);
    expect(order('top4', -1)).toEqual(['b', 'a', 'd', 'c']);
    expect(order('trend', 1)).toEqual(['b', 'd', 'a', 'c']); // by the latest bucket
  });
  it('a row with no value sorts last in either direction', () => {
    expect(order('avg', 1, ['z']).at(-1)).toBe('z');
    expect(order('avg', -1, ['z']).at(-1)).toBe('z');
    expect(order('games', -1, ['z']).at(-1)).toBe('z');
  });
  it('cards: every column sorts, missing values last', () => {
    const f = { ...DEFAULT_FILTER, min: 1 };
    const ids = (sort: string, dir: number) => rowsFor(data(), { ...f, sort, dir }, cards, null).map((i) => i.id);
    expect(ids('taken', -1)).toEqual(['gone', 'm1', 'm2']);
    expect(ids('name', 1)).toEqual(['m1', 'm2', 'gone']); // Alpha, Beta, then the unknown id by its id
    expect(ids('trend', 1)).toEqual(['m1', 'gone', 'm2']); // no sparkline anywhere: confident first, then by taken
    expect(ids('passedAvg', 1)).toEqual(['m1', 'gone', 'm2']); // m1 has the evidence; then the dimmed rows by place (4.5 vs 4.5, by taken)
  });
});

describe('long lists: search and Any sample', () => {
  it('matches every word, ignoring case and accents', () => {
    expect(matchesQuery('Ruby Hoarder', 'ruby')).toBe(true);
    expect(matchesQuery('Ruby Hoarder', 'hoard rub')).toBe(true);
    expect(matchesQuery('Café Golem', 'cafe')).toBe(true);
    expect(matchesQuery('Ruby Hoarder', 'gold')).toBe(false);
  });
  it('filters by card and rune name', () => {
    const f = { ...DEFAULT_FILTER, min: 1 };
    expect(rowsFor(data(), { ...f, q: 'bet' }, cards, null).map((i) => i.id)).toEqual(['m2']);
    expect(rowsFor(data(), { ...f, view: 'runes', q: 'storm' }, cards, null, { rune_a: { name: 'Storm Rune' } }).map((i) => i.id)).toEqual(['rune_a']);
    expect(rowsFor(data(), { ...f, view: 'runes', q: 'frost' }, cards, null, { rune_a: { name: 'Storm Rune' } })).toEqual([]);
  });
  it('Any sample with a set lists the set cards nobody was offered, as zero rows', () => {
    const more = { ...cards, m3: { name: 'Gamma', tier: 2, tribe: 'beast', spell: false, art: null } };
    expect(rowsFor(data(), { ...DEFAULT_FILTER, min: 0 }, more, ['m1', 'm2', 'm3']).map((i) => [i.id, i.seen])).toEqual([['m1', 50], ['m2', 12], ['m3', 0]]);
    expect(rowsFor(data(), { ...DEFAULT_FILTER, min: 1 }, more, ['m1', 'm2', 'm3']).map((i) => i.id)).toEqual(['m1', 'm2']);
  });
});
