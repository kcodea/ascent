import { describe, expect, it } from 'vitest';
import { fixtureTiers } from './fixture2';
import { TIER_MAX_ROUND, TIER_MIN_RUNS, renderTierCurve, tierChart, tierGapChart, tierSeries, tierTable } from './tierCurve';
import type { TierCurveData } from './types';

/** The Balance tab's shop tier by round (owner 2026-12-10): all runs, wins, top 4, bottom 4. */
const data = (rounds: TierCurveData['rounds']): TierCurveData =>
  ({ tz: 'UTC', from: '2026-12-01', to: '2026-12-10', mode: 'ranked', set: 'set2', runs: 20, wins: 5, top4: 10, bottom4: 10, rounds });

describe('tierSeries', () => {
  it('builds the four lines in order, each from its own columns', () => {
    const s = tierSeries(data([[1, 20, 1, 5, 1, 10, 1, 10, 1], [2, 20, 1.9, 5, 2, 10, 2, 10, 1.8]]));
    expect(s.map((x) => x.key)).toEqual(['all', 'win', 'top4', 'bottom4']);
    expect(s.map((x) => x.runs)).toEqual([20, 5, 10, 10]);
    expect(s[0]!.points).toEqual([{ round: 1, n: 20, avg: 1 }, { round: 2, n: 20, avg: 1.9 }]);
    expect(s[3]!.points[1]).toEqual({ round: 2, n: 10, avg: 1.8 });
  });
  it('ends a line at the first round under the minimum sample, and never resumes it', () => {
    const s = tierSeries(data([
      [1, 20, 1, 5, 1, 10, 1, 10, 1],
      [2, 14, 2, 5, 2, 10, 2, TIER_MIN_RUNS - 1, 2], // bottom 4 thin here
      [3, 16, 3, 5, 3, 10, 3, 6, 3], // enough again, but the line has ended
    ]));
    expect(s.find((x) => x.key === 'bottom4')!.points.map((p) => p.round)).toEqual([1]);
    expect(s.find((x) => x.key === 'all')!.points.map((p) => p.round)).toEqual([1, 2, 3]);
  });
  it('caps every line at round 15', () => {
    const long = data(Array.from({ length: 20 }, (_, i): TierCurveData['rounds'][number] => [i + 1, 20, 2, 5, 2, 10, 2, 10, 2]));
    expect(TIER_MAX_ROUND).toBe(15);
    expect(tierSeries(long).map((x) => x.points.length)).toEqual([15, 15, 15, 15]);
  });
  it('stops at a missing round and at a null average', () => {
    const s = tierSeries(data([[1, 20, 1, 5, 1, 10, 1, 10, 1], [3, 20, 2, 5, 2, 10, 2, 10, 2]]));
    expect(s[0]!.points).toHaveLength(1);
    expect(tierSeries(data([[1, 20, 1, 6, null, 10, 1, 10, 1]]))[1]!.points).toEqual([]);
  });
});

describe('tierChart', () => {
  const series = tierSeries(fixtureTiers());
  const svg = tierChart(series, 800);
  it('draws one path per line, the average as the heavy line with its value at every round, and a hover column per round', () => {
    expect(svg.match(/<path class="line /g)).toHaveLength(4);
    expect(svg).toContain('class="line tc-avg l1"');
    expect(svg.match(/class="tc-val"/g)).toHaveLength(series[0]!.points.length);
    const rounds = Math.max(...series.map((s) => s.points.length));
    expect(svg.match(/class="hit"/g)).toHaveLength(rounds);
    expect(svg).toContain('data-tip="Round 1: Average 1.00 (320) · Wins (1st) 1.00 (40) · Top 4 1.00 (160) · Bottom 4 1.00 (160)"');
  });
  it('labels the tier axis from 1 to at least 6 and never emits NaN', () => {
    for (let t = 1; t <= 6; t++) expect(svg).toContain(`text-anchor="end">${t}</text>`);
    expect(svg).not.toContain('NaN');
  });
  it('a line that ended early is left out of later rounds\' hover text', () => {
    const last = svg.match(/data-tip="(Round \d+: [^"]*)"/g)!.at(-1)!;
    expect(last).not.toContain('Bottom 4');
  });
});

describe('tierGapChart and tierTable', () => {
  const series = tierSeries(data([[1, 20, 2, 5, 2.3, 10, 2.1, 10, 1.9], [2, 20, 3, 5, 3, 10, 3.05, 10, 2.95]]));
  it('the zoom draws the three groups against the average, never the average itself', () => {
    const svg = tierGapChart(series, 800);
    expect(svg.match(/<path class="line /g)).toHaveLength(3);
    expect(svg).toContain('data-tip="Round 1: Wins (1st) +0.30 · Top 4 +0.10 · Bottom 4 -0.10"');
    expect(svg).toContain('tc-zero');
    expect(svg).not.toContain('NaN');
  });
  it('the table has a column per round and, per line, its average, its gap to the average and its runs', () => {
    const html = tierTable(series);
    expect(html.match(/<th scope="col">/g)).toHaveLength(3); // Round, 1, 2
    expect(html.match(/class="tc-rowavg"/g)).toHaveLength(4);
    expect(html.match(/class="tc-rowgap"/g)).toHaveLength(3);
    expect(html.match(/class="tc-rowruns"/g)).toHaveLength(4);
    expect(html).toContain('<span class="tc-up">+0.30</span>');
    expect(html).toContain('<span class="tc-down">-0.10</span>');
  });
});

describe('renderTierCurve', () => {
  it('shows the legend with run counts, the chart and the numbers', () => {
    const html = renderTierCurve(fixtureTiers(), 800);
    expect(html).toContain('Wins (1st)');
    expect(html).toContain('320 runs');
    expect(html).toContain('<svg');
    expect(html).toContain('Against the average');
    expect(html.match(/<svg/g)).toHaveLength(2);
    expect(html).toContain('class="dk-tiertable"');
    expect(html).not.toContain('<details');
  });
  it('says so when the read failed or the sample is too small', () => {
    expect(renderTierCurve(null, 800)).toContain('could not be read');
    expect(renderTierCurve(data([[1, 2, 1, 0, null, 1, 1, 1, 1]]), 800)).toContain('Not enough runs');
  });
});
