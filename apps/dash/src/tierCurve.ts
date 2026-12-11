// The Balance tab's SHOP TIER BY ROUND (owner 2026-12-10): one line each for all runs, winners, the top 4 and the bottom
// 4. Pure: data in, an HTML string out. The chart is static inline SVG (drawn once per render, nothing animated).
import { esc, int } from './format';
import type { TierCurveData, TierRoundRow } from './types';

/** A line ends at the first round where fewer runs than this were still playing (a thin average is noise). */
export const TIER_MIN_RUNS = 5;
/** The chart and the table stop here (owner 2026-12-10: "you can cap it at round 15"); later rounds are a few long games. */
export const TIER_MAX_ROUND = 15;

export interface TierSeries { key: 'all' | 'win' | 'top4' | 'bottom4'; label: string; slot: number; dashed?: boolean; runs: number; points: Array<{ round: number; n: number; avg: number }> }

const GROUPS: Array<{ key: TierSeries['key']; label: string; slot: number; dashed?: boolean; n: number; avg: number; total: (d: TierCurveData) => number }> = [
  { key: 'all', label: 'Average', slot: 1, n: 1, avg: 2, total: (d) => d.runs },
  { key: 'win', label: 'Wins (1st)', slot: 4, n: 3, avg: 4, total: (d) => d.wins },
  { key: 'top4', label: 'Top 4', slot: 3, n: 5, avg: 6, total: (d) => d.top4 },
  { key: 'bottom4', label: 'Bottom 4', slot: 2, n: 7, avg: 8, total: (d) => d.bottom4 },
];

/** The four lines. Each runs from round 1 and stops before the first round that is missing or under `minRuns`, and at
 *  `maxRound`. */
export function tierSeries(d: TierCurveData, minRuns = TIER_MIN_RUNS, maxRound = TIER_MAX_ROUND): TierSeries[] {
  const byRound = new Map<number, TierRoundRow>(d.rounds.map((r) => [r[0], r]));
  return GROUPS.map((g) => {
    const points: TierSeries['points'] = [];
    for (let round = 1; round <= maxRound; round++) {
      const row = byRound.get(round);
      const n = row ? Number(row[g.n]) : 0;
      const avg = row ? row[g.avg] : null;
      if (!row || avg == null || n < minRuns) break;
      points.push({ round, n, avg: Number(avg) });
    }
    return { key: g.key, label: g.label, slot: g.slot, dashed: g.dashed, runs: g.total(d), points };
  });
}

const PAD = { top: 22, right: 16, bottom: 26, left: 40 };
const signed = (v: number): string => { const t = Math.abs(v).toFixed(2); return t === '0.00' ? t : `${v > 0 ? '+' : '-'}${t}`; };

function axes(rounds: number, width: number, height: number) {
  const iw = Math.max(10, width - PAD.left - PAD.right);
  const ih = height - PAD.top - PAD.bottom;
  const col = iw / rounds;
  const x = (round: number) => PAD.left + col * (round - 1) + col / 2;
  let xl = '';
  for (let r = 1; r <= rounds; r++) xl += `<text x="${x(r).toFixed(1)}" y="${height - 6}" text-anchor="middle">${r}</text>`;
  return { iw, ih, col, x, xl };
}
function hitCols(series: TierSeries[], rounds: number, col: number, height: number, text: (s: TierSeries, r: number) => string | null): string {
  let out = '';
  for (let r = 1; r <= rounds; r++) {
    const parts = series.map((s) => text(s, r)).filter(Boolean);
    out += `<rect class="hit" data-tip="${esc(`Round ${r}: ${parts.join(' · ')}`)}" x="${(PAD.left + col * (r - 1)).toFixed(1)}" y="0" width="${col.toFixed(1)}" height="${height - PAD.bottom}"/>`;
  }
  return out;
}

/** THE CURVE: x = round, y = shop tier from 1. The average is the heavy line with its value printed at every round;
 *  the three groups are thin lines over it. Each round is a hover column whose `data-tip` reads every line. */
export function tierChart(series: TierSeries[], width: number, height = 380): string {
  const rounds = Math.max(1, ...series.map((s) => s.points.length));
  const top = Math.max(6, Math.ceil(Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.avg)))));
  const { iw, ih, col, x, xl } = axes(rounds, width, height);
  const y = (tier: number) => PAD.top + ih - ((tier - 1) / (top - 1)) * ih;
  let out = '';
  for (let t = 1; t <= top; t += 0.5) {
    const whole = Number.isInteger(t);
    out += `<line class="gridline${whole ? '' : ' tc-half'}" x1="${PAD.left}" x2="${PAD.left + iw}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`;
    if (whole) out += `<text x="${PAD.left - 8}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${t}</text>`;
  }
  const path = (s: TierSeries) => s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.round).toFixed(1)},${y(p.avg).toFixed(1)}`).join('');
  for (const s of series) if (s.key !== 'all' && s.points.length) out += `<path class="line tc-thin l${s.slot}" d="${path(s)}"/>`;
  const all = series.find((s) => s.key === 'all');
  if (all?.points.length) {
    out += `<path class="line tc-avg l${all.slot}" d="${path(all)}"/>`;
    for (const p of all.points) {
      out += `<circle class="dot f${all.slot}" cx="${x(p.round).toFixed(1)}" cy="${y(p.avg).toFixed(1)}" r="3.5"/>`;
      out += `<text class="tc-val" x="${x(p.round).toFixed(1)}" y="${(y(p.avg) - 10).toFixed(1)}" text-anchor="middle">${p.avg.toFixed(2)}</text>`;
    }
  }
  out += hitCols(series, rounds, col, height, (s, r) => { const p = s.points[r - 1]; return p ? `${s.label} ${p.avg.toFixed(2)} (${int(p.n)})` : null; });
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Average shop tier by round: ${esc(series.map((s) => s.label).join(', '))}">${out}${xl}</svg>`;
}

/** THE ZOOM: each group's gap to the average in the same round (group average minus the average). The curve's lines
 *  sit within a fraction of a tier of each other, so this is where the difference between the groups is read. */
export function tierGapChart(series: TierSeries[], width: number, height = 240): string {
  const all = series.find((s) => s.key === 'all');
  const groups = series.filter((s) => s.key !== 'all');
  const rounds = Math.max(1, all?.points.length ?? 0);
  const gap = (s: TierSeries, r: number): number | null => { const p = s.points[r - 1], b = all?.points[r - 1]; return p && b ? p.avg - b.avg : null; };
  const gaps = groups.flatMap((s) => s.points.map((p) => gap(s, p.round))).filter((v): v is number => v != null);
  const span = Math.max(0.1, Math.ceil(Math.max(0, ...gaps.map(Math.abs)) * 10) / 10);
  const { iw, ih, col, x, xl } = axes(rounds, width, height);
  const y = (v: number) => PAD.top + ih / 2 - (v / span) * (ih / 2);
  const step = span > 0.4 ? 0.2 : 0.1;
  let out = '';
  for (let k = -Math.round(span / step); k <= Math.round(span / step); k++) {
    const v = k * step;
    out += `<line class="gridline${k === 0 ? ' tc-zero' : ''}" x1="${PAD.left}" x2="${PAD.left + iw}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${PAD.left - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${k === 0 ? '0' : signed(v).replace(/0$/, '')}</text>`;
  }
  for (const s of groups) {
    const pts = s.points.map((p) => ({ r: p.round, v: gap(s, p.round) })).filter((p): p is { r: number; v: number } => p.v != null);
    if (!pts.length) continue;
    out += `<path class="line l${s.slot}" d="${pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.r).toFixed(1)},${y(p.v).toFixed(1)}`).join('')}"/>`;
    for (const p of pts) out += `<circle class="dot f${s.slot}" cx="${x(p.r).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3"/>`;
  }
  out += hitCols(groups, rounds, col, height, (s, r) => { const v = gap(s, r); return v == null ? null : `${s.label} ${signed(v)}`; });
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Shop tier against the average by round: ${esc(groups.map((s) => s.label).join(', '))}">${out}${xl}</svg>`;
}

/** THE NUMBERS, always shown under the charts: a column per round (lined up to read across), a row per line with its
 *  average tier, its gap to the average, and how many runs were still playing. */
export function tierTable(series: TierSeries[]): string {
  const rounds = Math.max(0, ...series.map((s) => s.points.length));
  const all = series.find((s) => s.key === 'all');
  const cols = Array.from({ length: rounds }, (_, i) => i + 1);
  const row = (label: string, cls: string, cell: (r: number) => string) => `<tr class="${cls}"><th scope="row">${label}</th>${cols.map((r) => `<td>${cell(r)}</td>`).join('')}</tr>`;
  let body = '';
  for (const s of series) {
    const name = `<i class="ln c${s.slot}"></i>${esc(s.label)}`;
    body += row(name, 'tc-rowavg', (r) => s.points[r - 1]?.avg.toFixed(2) ?? '');
    if (s.key !== 'all') body += row('vs average', 'tc-rowgap', (r) => { const p = s.points[r - 1], b = all?.points[r - 1]; if (!p || !b) return ''; const v = p.avg - b.avg; return `<span class="${v > 0.005 ? 'tc-up' : v < -0.005 ? 'tc-down' : ''}">${signed(v)}</span>`; });
    body += row('runs', 'tc-rowruns', (r) => { const p = s.points[r - 1]; return p ? int(p.n) : ''; });
  }
  return `<div class="dk-tablewrap"><table class="dk-tiertable"><thead><tr><th scope="col">Round</th>${cols.map((r) => `<th scope="col">${r}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/** The section body: the curve, the zoom, a plain note on how to read them, and the numbers. `null` = the read failed. */
export function renderTierCurve(d: TierCurveData | null, width: number): string {
  if (!d) return '<p class="dk-empty">Shop tier by round could not be read.</p>';
  const series = tierSeries(d);
  if (!series[0]!.points.length) return `<p class="dk-empty">Not enough runs in range for a tier curve (needs ${TIER_MIN_RUNS} or more still playing in round 1).</p>`;
  const legend = (list: TierSeries[]) => `<div class="dk-legend">${list.map((s) => `<span><i class="ln c${s.slot}"></i>${esc(s.label)} <span class="dk-tdim">${int(s.runs)} runs</span></span>`).join('')}</div>`;
  return `${legend(series)}<div class="dk-chart">${tierChart(series, width)}</div>
    <h3 class="dk-tiersub">Against the average</h3>
    <p class="dk-tiernote">How far each group's tier sits above or below the average in the same round. Above zero means tiering up faster than the field.</p>
    ${legend(series.filter((s) => s.key !== 'all'))}<div class="dk-chart">${tierGapChart(series, width)}</div>
    <h3 class="dk-tiersub">Numbers</h3>
    ${tierTable(series)}
    <p class="dk-tiernote">Rounds 1 to ${TIER_MAX_ROUND}. A run counts only in the rounds it played, so later rounds hold fewer runs; a line ends where fewer than ${TIER_MIN_RUNS} were still playing.</p>`;
}
