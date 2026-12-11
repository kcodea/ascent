// The Balance tab's SHOP TIER BY ROUND (owner 2026-12-10): one line each for all runs, winners, the top 4 and the bottom
// 4. Pure: data in, an HTML string out. The chart is static inline SVG (drawn once per render, nothing animated).
import { esc, int } from './format';
import type { TierCurveData, TierRoundRow } from './types';

/** A line ends at the first round where fewer runs than this were still playing (a thin average is noise). */
export const TIER_MIN_RUNS = 5;

export interface TierSeries { key: 'all' | 'win' | 'top4' | 'bottom4'; label: string; slot: number; dashed?: boolean; runs: number; points: Array<{ round: number; n: number; avg: number }> }

const GROUPS: Array<{ key: TierSeries['key']; label: string; slot: number; dashed?: boolean; n: number; avg: number; total: (d: TierCurveData) => number }> = [
  { key: 'all', label: 'All runs', slot: 1, dashed: true, n: 1, avg: 2, total: (d) => d.runs },
  { key: 'win', label: 'Wins (1st)', slot: 4, n: 3, avg: 4, total: (d) => d.wins },
  { key: 'top4', label: 'Top 4', slot: 3, n: 5, avg: 6, total: (d) => d.top4 },
  { key: 'bottom4', label: 'Bottom 4', slot: 2, n: 7, avg: 8, total: (d) => d.bottom4 },
];

/** The four lines. Each runs from round 1 and stops before the first round that is missing or under `minRuns`. */
export function tierSeries(d: TierCurveData, minRuns = TIER_MIN_RUNS): TierSeries[] {
  const byRound = new Map<number, TierRoundRow>(d.rounds.map((r) => [r[0], r]));
  return GROUPS.map((g) => {
    const points: TierSeries['points'] = [];
    for (let round = 1; ; round++) {
      const row = byRound.get(round);
      const n = row ? Number(row[g.n]) : 0;
      const avg = row ? row[g.avg] : null;
      if (!row || avg == null || n < minRuns) break;
      points.push({ round, n, avg: Number(avg) });
    }
    return { key: g.key, label: g.label, slot: g.slot, dashed: g.dashed, runs: g.total(d), points };
  });
}

const PAD = { top: 12, right: 14, bottom: 26, left: 34 };

/** The line chart: x = round, y = shop tier from 1. Each round is a hover column whose `data-tip` reads every line. */
export function tierChart(series: TierSeries[], width: number, height = 240): string {
  const rounds = Math.max(1, ...series.map((s) => s.points.length));
  const top = Math.max(6, Math.ceil(Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.avg)))));
  const iw = Math.max(10, width - PAD.left - PAD.right);
  const ih = height - PAD.top - PAD.bottom;
  const col = iw / rounds;
  const x = (round: number) => PAD.left + col * (round - 1) + col / 2;
  const y = (tier: number) => PAD.top + ih - ((tier - 1) / (top - 1)) * ih;
  let out = '';
  for (let t = 1; t <= top; t++) out += `<line class="gridline" x1="${PAD.left}" x2="${PAD.left + iw}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text x="${PAD.left - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${t}</text>`;
  const every = Math.max(1, Math.ceil(26 / col));
  for (let r = 1; r <= rounds; r++) if ((r - 1) % every === 0) out += `<text x="${x(r).toFixed(1)}" y="${height - 6}" text-anchor="middle">${r}</text>`;
  for (const s of series) {
    if (!s.points.length) continue;
    const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.round).toFixed(1)},${y(p.avg).toFixed(1)}`).join('');
    out += `<path class="line l${s.slot}${s.dashed ? ' dash' : ''}" d="${d}"/>`;
    const last = s.points[s.points.length - 1]!;
    out += `<circle class="dot f${s.slot}" cx="${x(last.round).toFixed(1)}" cy="${y(last.avg).toFixed(1)}" r="4"/>`;
  }
  for (let r = 1; r <= rounds; r++) {
    const parts = series.map((s) => { const p = s.points[r - 1]; return p ? `${s.label} ${p.avg.toFixed(2)} (${int(p.n)})` : null; }).filter(Boolean);
    out += `<rect class="hit" data-tip="${esc(`Round ${r}: ${parts.join(' · ')}`)}" x="${(PAD.left + col * (r - 1)).toFixed(1)}" y="0" width="${col.toFixed(1)}" height="${height - PAD.bottom}"/>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Average shop tier by round: ${esc(series.map((s) => s.label).join(', '))}">${out}</svg>`;
}

/** The numbers behind the chart, one row per round. */
function tierTable(series: TierSeries[]): string {
  const rounds = Math.max(0, ...series.map((s) => s.points.length));
  let rows = '';
  for (let r = 1; r <= rounds; r++) {
    rows += `<tr><td>${r}</td>${series.map((s) => { const p = s.points[r - 1]; return p ? `<td>${p.avg.toFixed(2)} <span class="dk-tdim">${int(p.n)}</span></td>` : '<td class="dk-tdim">.</td>'; }).join('')}</tr>`;
  }
  return `<details class="dk-tiernums"><summary>Numbers</summary><div class="dk-tablewrap"><table class="dk-baltable"><thead><tr><th>Round</th>${series.map((s) => `<th>${esc(s.label)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

/** The section body: legend, chart, a plain note on how to read it, and the numbers. `null` = the read failed. */
export function renderTierCurve(d: TierCurveData | null, width: number): string {
  if (!d) return '<p class="dk-empty">Shop tier by round could not be read.</p>';
  const series = tierSeries(d);
  if (!series[0]!.points.length) return `<p class="dk-empty">Not enough runs in range for a tier curve (needs ${TIER_MIN_RUNS} or more still playing in round 1).</p>`;
  const legend = `<div class="dk-legend">${series.map((s) => `<span><i class="ln c${s.slot}"></i>${esc(s.label)} <span class="dk-tdim">${int(s.runs)} runs</span></span>`).join('')}</div>`;
  return `${legend}<div class="dk-chart">${tierChart(series, width)}</div>
    <p class="dk-tiernote">Average shop tier held in each round. A run counts only in the rounds it played, so later rounds hold fewer runs; a line ends where fewer than ${TIER_MIN_RUNS} were still playing. Hover a round for each line's value and run count.</p>
    ${tierTable(series)}`;
}
