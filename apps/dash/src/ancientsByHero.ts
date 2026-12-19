// ANCIENT SELECTIONS PER HERO (owner 2026-12-01, on the Balance tab's Ancients view): "i need to see the ancient
// selections per hero as well. this data is good but i need the deeper analysis".
//
// The read is analytics_ancients (supabase/migrations/2026-12-09-analytics-ancients-by-hero.sql): lobby runs that reached
// the Ancient awakening, per hero and per Ancient. The page lays it out as one grid, a hero per row and an Ancient per
// column, read one way at a time (the big toggle): how often the hero TAKES it when it is offered, the average place of
// the runs that picked it, or that place against the hero's own average with any Ancient. A Heroes-tab row opens the
// same numbers for that one hero. Everything is a raw association, like the rest of the tab.
import { esc, int, pct, place, titleCase } from './format';
import type { Ctx } from './sections';
import type { AncientsData } from './types';

/** A cell reads only from this many observations (offers for the pick rate, picked runs for a place); below it, dimmed. */
export const PAIR_MIN = 5;

export type AncMetric = 'pick' | 'avg' | 'vsHero';
export const ANC_METRICS: ReadonlyArray<[AncMetric, string]> = [['pick', 'Pick rate when offered'], ['avg', 'Avg place when picked'], ['vsHero', "vs hero's average"]];

export interface PairCell {
  offered: number; took: number; n: number; players: number; avg: number | null; top4: number | null;
  /** Taken when offered, of the times it was offered (null: never offered in a recorded offer). */
  pick: number | null;
  /** The hero's own average place (runs with any Ancient) minus this Ancient's. Positive = it finished higher. */
  vsHero: number | null;
  /** The field's average place minus this Ancient's on this hero. Positive = higher than the field. */
  vsField: number | null;
}
export interface HeroAncients { id: string; runs: number; offers: number; picked: number; players: number; avg: number | null; top4: number | null; cells: Record<string, PairCell> }
export interface AncientGrid { ancients: string[]; heroes: HeroAncients[]; totals: Record<string, { offered: number; took: number; n: number }> }

const EMPTY: PairCell = { offered: 0, took: 0, n: 0, players: 0, avg: null, top4: null, pick: null, vsHero: null, vsField: null };

/** The grid: every Ancient the roster lists (then any other the data names), every hero with a run, most runs first. */
export function ancientGrid(d: AncientsData, roster: string[], field: number | null): AncientGrid {
  const ancients = [...roster];
  for (const p of d.pairs) if (!ancients.includes(p[1])) ancients.push(p[1]);
  const heroes = new Map<string, HeroAncients>();
  for (const h of d.heroes) heroes.set(h.id, { ...h, cells: {} });
  const totals: AncientGrid['totals'] = {};
  for (const a of ancients) totals[a] = { offered: 0, took: 0, n: 0 };
  for (const [hero, anc, offered, took, n, players, avg, top4] of d.pairs) {
    let h = heroes.get(hero);
    if (!h) { h = { id: hero, runs: 0, offers: 0, picked: 0, players: 0, avg: null, top4: null, cells: {} }; heroes.set(hero, h); }
    h.cells[anc] = {
      offered, took, n, players, avg, top4,
      pick: offered > 0 ? took / offered : null,
      vsHero: avg != null && h.avg != null && n > 0 ? h.avg - avg : null,
      vsField: avg != null && field != null && n > 0 ? field - avg : null,
    };
    const t = totals[anc]!;
    t.offered += offered; t.took += took; t.n += n;
  }
  const list = [...heroes.values()].sort((a, z) => z.runs - a.runs || a.id.localeCompare(z.id));
  return { ancients, heroes: list, totals };
}

export const cellOf = (h: HeroAncients, anc: string): PairCell => h.cells[anc] ?? EMPTY;

/** Is this cell's number worth reading under the metric (enough offers for a rate, enough picks for a place)? */
export function cellLow(c: PairCell, m: AncMetric): boolean {
  return m === 'pick' ? c.offered < PAIR_MIN : c.n < PAIR_MIN;
}

/** The value a column sorts by (null = nothing to show, sorts last). */
export function cellValue(c: PairCell, m: AncMetric): number | null {
  return m === 'pick' ? c.pick : m === 'avg' ? (c.n ? c.avg : null) : c.vsHero;
}

export interface AncSort { metric: AncMetric; sort: string; dir: number }
export const DEFAULT_ANC_SORT: AncSort = { metric: 'pick', sort: 'runs', dir: -1 };

/** Rows sorted: by name, by runs, or by one Ancient's column under the metric (dim cells below, empty cells last). */
export function sortHeroes(g: AncientGrid, s: AncSort, nameOf: (id: string) => string): HeroAncients[] {
  const rows = [...g.heroes];
  if (s.sort === 'name') return rows.sort((a, z) => nameOf(a.id).localeCompare(nameOf(z.id)) * s.dir);
  if (s.sort === 'runs') return rows.sort((a, z) => (a.runs - z.runs) * s.dir || a.id.localeCompare(z.id));
  const anc = s.sort;
  return rows.sort((a, z) => {
    const ca = cellOf(a, anc), cz = cellOf(z, anc);
    const la = cellLow(ca, s.metric) ? 1 : 0, lz = cellLow(cz, s.metric) ? 1 : 0;
    if (la !== lz) return la - lz;
    const va = cellValue(ca, s.metric), vz = cellValue(cz, s.metric);
    if (va == null || vz == null) return va == null && vz == null ? z.runs - a.runs : va == null ? 1 : -1;
    return (va - vz) * s.dir || z.runs - a.runs;
  });
}

/** First click on a column: a rate or a gap high first, a place low first, names A to Z, runs high first. */
export function nextAncSort(cur: AncSort, key: string): AncSort {
  if (cur.sort === key) return { ...cur, dir: -cur.dir };
  const dir = key === 'name' ? 1 : key === 'runs' ? -1 : cur.metric === 'avg' ? 1 : -1;
  return { ...cur, sort: key, dir };
}

// ── Render ───────────────────────────────────────────────────────────────────────────────────────────────────
const sign = (d: number): string => `${d > 0 ? '+' : ''}${d.toFixed(2)}`;

function cellHtml(c: PairCell, m: AncMetric): string {
  const low = cellLow(c, m);
  if (m === 'pick') {
    if (!c.offered) return '<td class="dk-acell none"><span class="dk-sub">not offered</span></td>';
    return `<td class="dk-acell${low ? ' low' : ''}" style="--h:${(c.pick ?? 0).toFixed(2)}"><b>${pct(c.pick)}</b><span class="dk-sub">${int(c.took)} of ${int(c.offered)}</span></td>`;
  }
  if (!c.n) return '<td class="dk-acell none"><span class="dk-sub">no picks</span></td>';
  if (m === 'avg') return `<td class="dk-acell${low ? ' low' : ''}"><b>${place(c.avg)}</b><span class="dk-sub">${int(c.n)} run${c.n === 1 ? '' : 's'} · Top 4 ${pct(c.top4)}</span></td>`;
  const d = c.vsHero;
  const heat = d == null ? 0 : Math.min(1, Math.abs(d) / 1.5);
  return `<td class="dk-acell gap ${d == null ? '' : d > 0 ? 'pos' : 'neg'}${low ? ' low' : ''}" style="--h:${heat.toFixed(2)}"><b>${d == null ? 'n/a' : sign(d)}</b><span class="dk-sub">${int(c.n)} run${c.n === 1 ? '' : 's'}</span></td>`;
}

const ancLead = (id: string, c: Pick<Ctx, 'names' | 'img'>): string => {
  const n = c.names?.ancients[id];
  return `<span class="dk-anchead">${n?.art ? c.img(n.art, 'dk-icon', 36) : ''}<span>${esc((n?.name ?? titleCase(id)).replace(/^Ancient of /, ''))}</span></span>`;
};

/** The "By hero" section under the Ancients table. `d` null = the read has not answered (or is not deployed yet). */
export function renderAncientsByHero(d: AncientsData | null, c: Ctx, s: AncSort, field: number | null): string {
  const head = `<div class="dk-anchero" id="anc-byhero"><div class="dk-anctop"><h3 class="dk-anctitle">Ancient picks by hero</h3>
    <div class="dk-ancmetric" role="group" aria-label="What each cell shows">${ANC_METRICS.map(([v, l]) => `<button type="button" class="dk-btn" data-ametric="${v}" aria-pressed="${v === s.metric}">${l}</button>`).join('')}</div></div>`;
  if (!d) return `${head}<p class="dk-empty">Ancient picks by hero are not available yet.</p></div>`;
  const roster = Object.keys(c.names?.ancients ?? {});
  const g = ancientGrid(d, roster, field);
  if (!g.heroes.length) return `${head}<p class="dk-empty">No run reached the Ancient awakening in this range.</p></div>`;
  const nameOf = (id: string) => c.game?.heroes[id]?.name ?? titleCase(id);
  const rows = sortHeroes(g, s, nameOf);
  const th = (key: string, label: string) => `<th${s.sort === key ? ` aria-sort="${s.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-asort="${esc(key)}">${label}</button></th>`;
  const total = (a: string) => { const t = g.totals[a]!; return t.offered ? `${pct(t.took / t.offered)} <span class="dk-sub">of ${int(t.offered)} offers</span>` : '<span class="dk-sub">no offers</span>'; };
  const explain = s.metric === 'pick'
    ? 'Each cell: how often this hero took the Ancient when it was one of the three offered.'
    : s.metric === 'avg' ? 'Each cell: the average place of this hero\'s runs that picked the Ancient. Lower is better.'
      : 'Each cell: this hero\'s average place with any Ancient, minus its average with this one. Green finished higher.';
  return `${head}
    <p class="dk-sub dk-ancnote">${esc(explain)} Dim cells have under ${PAIR_MIN} ${s.metric === 'pick' ? 'offers' : 'picks'}. Offers are recorded since 19 Nov; ${int(d.withOffer)} of ${int(d.runs)} runs here have one.</p>
    <div class="dk-tablewrap"><table class="dk-baltable dk-anctable"><thead><tr>${th('name', 'Hero')}${th('runs', 'Runs')}${g.ancients.map((a) => th(a, ancLead(a, c))).join('')}</tr>
      ${s.metric === 'pick' ? `<tr class="dk-anctotal"><td>All heroes</td><td class="dk-num">${int(d.runs)}</td>${g.ancients.map((a) => `<td>${total(a)}</td>`).join('')}</tr>` : ''}</thead>
    <tbody>${rows.map((h) => `<tr><td>${c.heroCell(h.id)}</td><td class="dk-num">${int(h.runs)}<span class="dk-sub">avg ${place(h.avg)}</span></td>${g.ancients.map((a) => cellHtml(cellOf(h, a), s.metric)).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}

/** A Heroes-tab row opened: that hero's Ancients, one line each (offered, taken, pick rate, place, vs its own average). */
export function renderHeroAncients(d: AncientsData | null, heroId: string, c: Ctx, field: number | null, cols: number): string {
  const wrap = (inner: string) => `<tr class="dk-heroanc"><td colspan="${cols}">${inner}</td></tr>`;
  if (!d) return wrap('<span class="dk-sub">Ancient picks by hero are not available yet.</span>');
  const g = ancientGrid(d, Object.keys(c.names?.ancients ?? {}), field);
  const h = g.heroes.find((x) => x.id === heroId);
  if (!h) return wrap('<span class="dk-sub">No run with this hero reached the Ancient awakening in this range.</span>');
  const lines = g.ancients.map((a) => {
    const x = cellOf(h, a);
    const vs = x.vsHero;
    return `<div class="dk-heroancrow${cellLow(x, 'avg') && cellLow(x, 'pick') ? ' low' : ''}">${ancLead(a, c)}
      <span><b>${x.offered ? pct(x.pick) : 'n/a'}</b> <span class="dk-sub">taken ${int(x.took)} of ${int(x.offered)} offers</span></span>
      <span><b>${x.n ? place(x.avg) : 'n/a'}</b> <span class="dk-sub">${int(x.n)} pick${x.n === 1 ? '' : 's'}</span></span>
      <span>${vs == null ? '<span class="dk-sub">n/a</span>' : `<span class="dk-drift ${vs > 0 ? 'pos' : 'neg'}">${sign(vs)}</span> <span class="dk-sub">vs its average</span>`}</span></div>`;
  }).join('');
  return wrap(`<div class="dk-heroanc-in"><div class="dk-sub">${int(h.runs)} runs reached the awakening · avg place with an Ancient ${place(h.avg)}</div>${lines}</div>`);
}
