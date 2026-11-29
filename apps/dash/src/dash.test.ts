import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deployPlan } from '../scripts/deployPlan.mjs';
import { fixtureBreakdown, fixtureOverview } from './fixture';
import { SERIES, bucketLabel, esc, minusDays, niceScale, seriesValues, titleCase, topHalfLabel } from './format';
import { LIVE_POLL_MS, customRange, isLive, parseHash, presetRange, toHash } from './range';
import { CACHE_TTL_MS } from './server/handler';
import type { GameMode } from './types';

describe('deployPlan (dashboard)', () => {
  it('defaults to a preview deploy of ascent-dash', () => {
    expect(deployPlan([])).toEqual({ branch: 'preview', args: ['pages', 'deploy', 'dist', '--project-name', 'ascent-dash', '--branch', 'preview'] });
  });
  it('refuses production without --owner-approved', () => {
    expect(deployPlan(['--production'])).toHaveProperty('error');
  });
  it('deploys main only with both flags', () => {
    expect(deployPlan(['--production', '--owner-approved'])).toMatchObject({ branch: 'main' });
    expect(deployPlan(['--owner-approved'])).toMatchObject({ branch: 'preview' });
  });
});

describe('format', () => {
  it('every game mode lands in exactly one chart series', () => {
    const modes: GameMode[] = ['ranked', 'unrated_lobby', 'practice', 'versus_duel', 'versus_group', 'versus_duos', 'ranked_duos', 'tutorial', 'other'];
    for (const m of modes) expect(SERIES.filter((s) => s.modes.includes(m)).length, m).toBe(1);
    expect(new Set(SERIES.map((s) => s.slot)).size).toBe(SERIES.length);
  });
  it('series values sum to the day total', () => {
    for (const d of fixtureOverview({ from: '2026-11-01', to: '2026-11-22' }, new Date('2026-11-22T12:00:00Z')).series) {
      expect(seriesValues(d).reduce((a, b) => a + b, 0)).toBe(d.games);
    }
  });
  it('escapes, labels and steps', () => {
    expect(esc('<b>"x"</b>')).toBe('&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
    expect(titleCase('disco_dan')).toBe('Disco Dan');
    expect(topHalfLabel(8)).toBe('Top 4');
    expect(topHalfLabel(2)).toBe('Win');
    expect(minusDays('2026-03-01', 1)).toBe('2026-02-28');
    expect(niceScale(37)).toEqual({ max: 40, step: 10 });
    expect(niceScale(0)).toEqual({ max: 4, step: 1 });
  });
});

describe('range (presets, URL hash, live)', () => {
  const T = '2026-11-22';
  it('presets', () => {
    expect(presetRange('today', T)).toEqual({ preset: 'today', from: T, to: T });
    expect(presetRange('yesterday', T)).toEqual({ preset: 'yesterday', from: '2026-11-21', to: '2026-11-21' });
    expect(presetRange('7d', T)).toMatchObject({ from: '2026-11-16', to: T });
    expect(presetRange('90d', T)).toMatchObject({ from: '2026-08-25', to: T });
    expect(presetRange('all', T)).toMatchObject({ from: null, to: T });
  });
  it('a custom range is ordered and never passes today, with no span cap', () => {
    expect(customRange('2026-12-30', '2026-11-01', T)).toEqual({ preset: null, from: '2026-11-01', to: T });
    expect(customRange('2020-01-01', '2026-11-22', T)).toEqual({ preset: null, from: '2020-01-01', to: T });
  });
  it('round-trips through the URL hash, and junk falls back to 7 days', () => {
    for (const r of [presetRange('today', T), presetRange('all', T), customRange('2026-01-01', '2026-02-01', T)]) {
      expect(parseHash(toHash(r, '0.1.0+abc'), T)).toEqual({ range: r, build: '0.1.0+abc' });
    }
    expect(toHash(presetRange('7d', T), '')).toBe('#range=7d');
    expect(parseHash('#from=2026-13-40&to=nope', T).range).toEqual(presetRange('7d', T));
    expect(parseHash('', T).range.preset).toBe('7d');
  });
  it('only a range that reaches today is live, and it never polls faster than the server cache', () => {
    expect(isLive(presetRange('today', T), T)).toBe(true);
    expect(isLive(presetRange('all', T), T)).toBe(true);
    expect(isLive(presetRange('yesterday', T), T)).toBe(false);
    expect(isLive(customRange('2026-01-01', '2026-02-01', T), T)).toBe(false);
    expect(LIVE_POLL_MS).toBeGreaterThanOrEqual(CACHE_TTL_MS);
  });
  it('bucket labels', () => {
    expect(bucketLabel('2026-11-22T14:00', 'hour')).toBe('14:00');
    expect(bucketLabel('2026-11-22T14:00', 'hour', true)).toBe('22 Nov, 14:00');
    expect(bucketLabel('2026-11-17T00:00', 'week', true)).toBe('Week of 17 Nov');
    expect(bucketLabel('2026-11-01T00:00', 'month')).toBe('Nov 2026');
  });
  it('the fixture buckets like the SQL: one day by hour, long ranges by week or month', () => {
    const now = new Date('2026-11-22T15:30:00Z');
    const day = fixtureOverview({ from: T, to: T }, now);
    expect(day.bucket).toBe('hour');
    expect(day.series).toHaveLength(16); // 00:00 .. 15:00
    expect(fixtureOverview({ from: '2026-01-01', to: T }, now).bucket).toBe('week');
    expect(fixtureOverview({ from: null, to: null }, now).previous).toBeNull();
  });
});

describe('the page', () => {
  const root = join(__dirname, '..');
  it('has no inline style attributes or inline scripts (the CSP in public/_headers forbids them)', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    for (const f of ['main.ts', 'charts.ts']) expect(readFileSync(join(root, 'src', f), 'utf8')).not.toMatch(/style="/);
    expect(readFileSync(join(root, 'public/_headers'), 'utf8')).toMatch(/frame-ancestors 'none'/);
  });
  it('never puts a secret in client code', () => {
    for (const f of ['main.ts', 'charts.ts', 'format.ts', 'fixture.ts']) {
      expect(readFileSync(join(root, 'src', f), 'utf8')).not.toMatch(/SERVICE_ROLE|service_role|supabase\.co/i);
    }
  });
  it('the fixture matches the contract shapes', () => {
    const b = fixtureBreakdown({ from: '2026-11-16', to: '2026-11-22' });
    expect(b.from).toBe('2026-11-16');
    expect(b.heroes.some((h) => h.band !== 'all')).toBe(true);
    expect(b.modes.length).toBeGreaterThan(0);
  });
  it('the fixture draws its heroes and tribes from the ids it is given (the synced live set)', () => {
    const b = fixtureBreakdown({}, { heroes: ['warden', 'indy'], tribes: ['kobold', 'dwarf'] });
    expect(new Set(b.heroes.map((h) => h.heroId))).toEqual(new Set(['warden', 'indy']));
    expect(new Set(b.tribesInRun.map((t) => t.tribe))).toEqual(new Set(['kobold', 'dwarf']));
  });
  it('art comes from the same origin, and the only outside host is the game\'s own Google Fonts', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)) expect(m[1]).toMatch(/^https:\/\/fonts\.(googleapis|gstatic)\.com/);
    expect(readFileSync(join(root, 'public/_headers'), 'utf8')).toMatch(/img-src 'self' data:;/);
  });
});

// The MMR ladder (R-RANK-MMR-01, 2026-11-28): six medals of FOUR divisions. The page read index / 3 until 2026-11-29, so a
// Silver 1 player (index 4) showed as Silver 2 and every Ascendant 3 or 4 fell off the ladder chart.
describe('division names follow the MMR ladder', () => {
  it('24 divisions, four to a medal, and the SQL medal_of agrees', async () => {
    const { DIVISIONS_PER_MEDAL: D, DIVISION_COUNT, MEDALS, divisionLabel, medalOfDivision } = await import('./format');
    const prog = await import('@game/progression');
    expect(D).toBe(prog.DIVISIONS_PER_MEDAL);
    expect(DIVISION_COUNT).toBe(24);
    for (let d = 0; d < DIVISION_COUNT; d++) expect(divisionLabel(d)).toBe(prog.divisionName(d));
    expect([0, 3, 4, 7, 8, 20, 23].map(medalOfDivision)).toEqual(['Bronze', 'Bronze', 'Silver', 'Silver', 'Gold', 'Ascendant', 'Ascendant']);
    expect(divisionLabel(4)).toBe('Silver 1');
    expect(divisionLabel(23)).toBe('Ascendant 4');
    // names baked by an older build (18 entries, the old ladder) are ignored, never read by index
    const old = Array.from({ length: 18 }, (_, i) => MEDALS[Math.floor(i / 3)] + ' ' + ((i % 3) + 1));
    expect(divisionLabel(4, old)).toBe('Silver 1');
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const sql = readFileSync(join(__dirname, '../../../supabase/migrations/2026-12-02-mmr-ladder.sql'), 'utf8');
    expect(sql.slice(sql.indexOf('function analytics.medal_of'))).toContain('least(p_division / 4, 5)');
  });

  it('the ladder chart draws four bars a medal', async () => {
    const { fixtureProgression } = await import('./fixture2');
    const p = fixtureProgression();
    expect(p.divisions).toHaveLength(24);
    expect(p.divisions[4]!.medal).toBe('Silver');
    expect(p.divisions[23]!.medal).toBe('Ascendant');
  });
});

describe('the placement chart (player panel)', () => {
  it('one dot per game, 1st at the top and 8th at the bottom, with the average line', async () => {
    const { placementChart } = await import('./charts');
    const svg = placementChart([1, 8, 4, 5], 400, 190);
    expect((svg.match(/class="pc-dot/g) ?? []).length).toBe(4);
    const ys = [...svg.matchAll(/class="pc-dot[^"]*" cx="[\d.]+" cy="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(ys[0]).toBeLessThan(ys[2]!); // 1st sits above 4th
    expect(ys[1]).toBeGreaterThan(ys[3]!); // 8th sits below 5th
    expect((svg.match(/pc-dot top/g) ?? []).length).toBe(2);
    expect((svg.match(/pc-dot low/g) ?? []).length).toBe(2);
    expect(svg).toContain('class="pc-avg"');
    expect(svg).toContain('average 4.50');
    expect((svg.match(/class="hit"/g) ?? []).length).toBe(4);
  });
  it('an empty list draws the frame and nothing else', async () => {
    const { placementChart } = await import('./charts');
    const svg = placementChart([], 300);
    expect(svg).not.toContain('pc-dot');
    expect(svg).not.toContain('pc-avg');
  });
});
