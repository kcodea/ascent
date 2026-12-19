import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { trendsSummary, HERO_D } from './careerTrendsDash';
import { mmrGeo, trendRuns } from './careerTrends';
import { sampleCareer } from './careerTrendsLab';
import type { CareerRun } from './careerData';

/** The Trends dashboard (owner 2026-12-01: "make this trends screen a AAA experience"): what each number means. */
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1, 20);
const run = (daysAgo: number, placement: number | null, heroId = 'warden', extra: Partial<CareerRun> = {}): CareerRun => ({
  id: Math.round(daysAgo * 1000), atMs: NOW - daysAgo * DAY, placement, heroId, ratingDelta: placement === null ? null : 50 - placement * 10,
  ratingAfter: 4000, apt: null, wave: 10, durationMs: null, dominantTribe: 'beast', ...extra,
} as unknown as CareerRun);

describe('trendsSummary', () => {
  it('the window against the window before it, and the placement distribution', () => {
    const runs = [run(1, 1), run(2, 3), run(3, 6), run(9, 5), run(10, 7)];
    const s = trendsSummary(runs, 7, NOW);
    expect(s.games).toBe(3);
    expect(s.prevGames).toBe(2);
    expect(s.avg).toBeCloseTo(10 / 3);
    expect(s.prevAvg).toBe(6);
    expect(s.top4).toBeCloseTo(200 / 3);
    expect(s.prevTop4).toBe(0);
    expect(s.firsts).toBe(1);
    expect(s.prevFirsts).toBe(0);
    expect(s.dist).toEqual([1, 0, 1, 0, 0, 1, 0, 0]);
    expect(s.mmrChange).toBe(40 + 20 - 10);
    expect(s.recent.map((r) => r.placement)).toEqual([1, 3, 6]); // newest first
  });

  it('All time has nothing before it; an empty earlier window is not a zero', () => {
    const s = trendsSummary([run(1, 2), run(40, 4)], 'all', NOW);
    expect(s.games).toBe(2);
    expect(s.prevGames).toBeNull();
    expect(s.prevAvg).toBeNull();
    const quiet = trendsSummary([run(1, 2)], 7, NOW);
    expect(quiet.prevGames).toBe(0);
    expect(quiet.prevAvg).toBeNull();
  });

  it('a best hero needs enough games; the most played is the most played', () => {
    const runs = [run(1, 1, 'aster'), run(1.2, 4, 'warden'), run(1.4, 5, 'warden'), run(1.6, 6, 'warden')];
    const s = trendsSummary(runs, 7, NOW);
    expect(s.bestHero?.id).toBe('warden'); // aster's single 1st is not enough games to be the best hero
    expect(s.mostPlayed?.id).toBe('warden');
    expect(s.mostPlayed?.games).toBe(3);
  });

  it('the current Top 4 streak counts back from the newest game; the best is the longest in the window', () => {
    const runs = [run(6, 1), run(5, 2), run(4, 3), run(3, 7), run(2, 4), run(1, 2)];
    const s = trendsSummary(runs, 7, NOW);
    expect(s.streakNow).toBe(2);
    expect(s.streakBest).toBe(3);
  });
});

describe('the rating chart', () => {
  it('flags each new medal the line reaches and always names the medal it ends in', () => {
    const runs = sampleCareer(140, 60, NOW);
    const { cur } = trendRuns(runs, 'all', NOW);
    const geo = mmrGeo(cur, null, NOW, HERO_D)!;
    const svg = renderToStaticMarkup(<svg>{geo.svg}</svg>);
    expect(svg).toContain('class="ct-mile"');
    expect(svg).toMatch(/class="ct-band-l now"[^>]*>Diamond</);
  });

  it('the small charts never draw medal flags (only the large one has room)', () => {
    const { cur } = trendRuns(sampleCareer(140, 60, NOW), 'all', NOW);
    expect(renderToStaticMarkup(<svg>{mmrGeo(cur, null, NOW)!.svg}</svg>)).not.toContain('ct-mile');
  });
});
