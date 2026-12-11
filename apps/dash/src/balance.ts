// THE DEV BALANCE VIEW (owner 2026-11-22: "this will become our new dev balance view"): heroes, tribes, Ancients from
// ranked Career rows; minions, spells and runes from run telemetry at EQUAL ACCESS. The method and the words are the
// in-game Balance Report's (packages/sim/src/reportCohorts.ts, playerReport.ts; owner ruling 2026-09-22): a "had it vs
// everyone else" gap is a survival statistic, so a card is compared with the runs that were OFFERED it and passed, a rune
// with the runs offered it at the forge that skipped it. These are RAW associations at equal access, not causal and not
// round-band adjusted; the page says so. The evidence gates and the Welch interval are the report's own numbers.
import { renderAncientsByHero, renderHeroAncients, type AncSort } from './ancientsByHero';
import { miniBar, trendSpark } from './charts';
import { esc, int, minusDays, pct, place, titleCase } from './format';
import { LOW_SAMPLE, section, stat, type Ctx } from './sections';
import type { AncientsData, TierCurveData, BalanceData, BalanceRow, GameData, GameNames, TrendItem } from './types';
import { renderTierCurve } from './tierCurve';

// ── The report's gates (packages/sim/src/playerReport.ts) ──────────────────────────────────────────────────────
export const WELCH_MIN_N = 5;
export const EVIDENCE_GATES = { candidate: { n: 10, players: 3 }, supported: { n: 20, players: 5 } } as const;
export type Evidence = 'insufficient' | 'candidate' | 'supported';

export interface Item {
  id: string; seen: number; taken: number; takenPlayers: number; takenAvg: number | null; takenVar: number | null; takenTop4: number | null;
  passed: number; passedPlayers: number; passedAvg: number | null; passedVar: number | null;
  finalN: number; finalAvg: number | null; finalGolden: number; series: Array<{ t: string; games: number; avgPlacement: number }>;
}
export const itemOf = (r: BalanceRow): Item => ({
  id: r[0], seen: r[1], taken: r[2], takenPlayers: r[3], takenAvg: r[4], takenVar: r[5], takenTop4: r[6], passed: r[7], passedPlayers: r[8],
  passedAvg: r[9], passedVar: r[10], finalN: r[11], finalAvg: r[12], finalGolden: r[13], series: (r[14] ?? []).map(([t, games, avg]) => ({ t, games, avgPlacement: avg })),
});

/** Evidence: both sides need the runs AND distinct players (one player's many runs is still one voice). */
export function evidenceOf(i: Pick<Item, 'taken' | 'passed' | 'takenPlayers' | 'passedPlayers'>): Evidence {
  const ok = (g: { n: number; players: number }) => i.taken >= g.n && i.passed >= g.n && i.takenPlayers >= g.players && i.passedPlayers >= g.players;
  return ok(EVIDENCE_GATES.supported) ? 'supported' : ok(EVIDENCE_GATES.candidate) ? 'candidate' : 'insufficient';
}

/** Passed minus taken average place (positive = taken finished HIGHER) with a 95% Welch interval; null under 5 a side. */
export function welch(i: Pick<Item, 'taken' | 'passed' | 'takenAvg' | 'passedAvg' | 'takenVar' | 'passedVar'>): { diff: number; lo: number; hi: number } | null {
  if (i.taken < WELCH_MIN_N || i.passed < WELCH_MIN_N || i.takenAvg == null || i.passedAvg == null) return null;
  const se = Math.sqrt((i.takenVar ?? 0) / i.taken + (i.passedVar ?? 0) / i.passed);
  const diff = i.passedAvg - i.takenAvg;
  return { diff, lo: diff - 1.96 * se, hi: diff + 1.96 * se };
}

/** The report's v2 wording: "1.1 better" / "0.6 worse" (places), "no clear difference", or "insufficient comparable data". */
export function verdictOf(i: Item): { text: string; cls: 'pos' | 'neg' | 'flat' | 'na'; evidence: Evidence } {
  const evidence = evidenceOf(i);
  const w = welch(i);
  if (!w || i.passed === 0) return { text: 'insufficient comparable data', cls: 'na', evidence };
  if (evidence === 'insufficient' || (w.lo <= 0 && w.hi >= 0)) return { text: 'no clear difference', cls: 'flat', evidence };
  return w.diff > 0 ? { text: `${w.diff.toFixed(1)} better`, cls: 'pos', evidence } : { text: `${Math.abs(w.diff).toFixed(1)} worse`, cls: 'neg', evidence };
}

// ── Views, filters, sorting ───────────────────────────────────────────────────────────────────────────────────
export const BAL_VIEWS = ['heroes', 'tribes', 'ancients', 'minions', 'spells', 'runes'] as const;
export type BalView = (typeof BAL_VIEWS)[number];
export const BAL_VIEW_LABEL: Record<BalView, string> = { heroes: 'Heroes', tribes: 'Tribes', ancients: 'Ancients', minions: 'Minions', spells: 'Spells', runes: 'Runes' };
export const BAL_MODES = [['ranked', 'Ranked lobby'], ['unrated', 'Unrated lobby'], ['all', 'All lobby']] as const;

export interface BalFilter { view: BalView; tribe: string; tier: number; min: number; sort: string; dir: number; q: string }
export const DEFAULT_FILTER: BalFilter = { view: 'minions', tribe: '', tier: 0, min: 10, sort: 'taken', dir: -1, q: '' };

export interface CardMeta { name: string; tier: number; tribe: string; tribe2?: string; spell: boolean; art: string | null }

// ── Sorting (owner 2026-11-30: "i want to be able to sort by the different columns") ─────────────────────────────
// Every column header is a button. The first click sorts in the column's natural direction (counts and rates high
// first, places low first since lower is better, names A to Z); a second click reverses it. A missing value (no game,
// no comparison) always sorts last, either way. Count and name sorts are plain; on a rate or place column the dimmed
// (insufficient evidence) rows stay below the confident ones, so a hero with one 1st place never heads "Avg place".
// The sparkline column sorts by its LATEST bucket's average place (low first).
export const isTrendView = (v: BalView): boolean => v === 'heroes' || v === 'tribes' || v === 'ancients';
/** Each column's first-click direction (1 = ascending, -1 = descending). */
export const SORT_DIR: Record<string, 1 | -1> = {
  name: 1, tier: 1, games: -1, taken: -1, players: -1, final: -1, avg: 1, vs: -1, top4: -1, pick: -1, takenAvg: 1, passedAvg: 1, diff: -1, trend: 1,
};
const PLAIN_SORT = new Set(['name', 'tier', 'games', 'taken', 'players', 'final']);
/** The order a view opens in (the order the page always had: most games / most taken first). */
export const defaultSort = (v: BalView): { sort: string; dir: number } => (isTrendView(v) ? { sort: 'games', dir: -1 } : { sort: 'taken', dir: -1 });
/** A header click: the same column reverses, a new column starts in its natural direction. */
export function nextSort(cur: { sort: string; dir: number }, key: string): { sort: string; dir: number } {
  return cur.sort === key ? { sort: key, dir: -cur.dir } : { sort: key, dir: SORT_DIR[key] ?? -1 };
}

const missing = (x: number | string | null): boolean => x == null || (typeof x === 'number' && Number.isNaN(x));
/** Sorts in place: missing values last, dimmed rows below on a rate / place column, then `tie`. */
export function sortRows<T>(rows: T[], sort: string, dir: number, key: (r: T) => number | string | null, low: (r: T) => boolean, tie: (a: T, z: T) => number): T[] {
  const split = !PLAIN_SORT.has(sort);
  return rows.sort((a, z) => {
    if (split) { const la = low(a) ? 1 : 0, lz = low(z) ? 1 : 0; if (la !== lz) return la - lz; }
    const x = key(a), y = key(z);
    const xn = missing(x), yn = missing(y);
    if (xn || yn) return xn === yn ? tie(a, z) : xn ? 1 : -1;
    const c = typeof x === 'string' ? x.localeCompare(String(y)) : (x as number) - (y as number);
    return c * dir || tie(a, z);
  });
}
const latestAvg = (series: ReadonlyArray<{ avgPlacement: number }>): number | null => (series.length ? series[series.length - 1]!.avgPlacement : null);
/** The name search on the card and rune views: every word must appear (case and accents ignored). */
export function matchesQuery(name: string, q: string): boolean {
  const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const n = norm(name);
  return norm(q).split(/\s+/).filter(Boolean).every((w) => n.includes(w));
}

const emptyItem = (id: string): Item => ({
  id, seen: 0, taken: 0, takenPlayers: 0, takenAvg: null, takenVar: null, takenTop4: null, passed: 0, passedPlayers: 0, passedAvg: null, passedVar: null,
  finalN: 0, finalAvg: null, finalGolden: 0, series: [],
});

/** The cards / runes the current view shows: kind, set, tribe, tier, minimum-sample and search filters, then the sort.
 *  At "Any" sample (min 0) with a set chosen, the set's cards nobody was offered in the range are listed too (all zero). */
export function rowsFor(b: BalanceData, f: BalFilter, cards: Record<string, CardMeta> | undefined, setCards: string[] | null, runeNames?: Record<string, { name: string }>): Item[] {
  const kind = f.view === 'runes' ? 'rune' : 'card';
  let items = (b.items[kind] ?? []).map(itemOf);
  if (kind === 'card') {
    if (f.min <= 0 && setCards) {
      const have = new Set(items.map((i) => i.id));
      for (const id of setCards) if (!have.has(id)) items.push(emptyItem(id));
    }
    const inSet = setCards ? new Set(setCards) : null;
    items = items.filter((i) => {
      const m = cards?.[i.id];
      if (!m) return f.view === 'minions' && !inSet; // unknown ids only when no set is chosen
      if ((f.view === 'spells') !== m.spell) return false;
      if (inSet && !inSet.has(i.id)) return false;
      if (f.tribe && m.tribe !== f.tribe && m.tribe2 !== f.tribe) return false;
      if (f.tier && m.tier !== f.tier) return false;
      return true;
    });
  }
  items = items.filter((i) => i.taken + i.passed >= f.min);
  const nameOf = (i: Item): string => (kind === 'card' ? cards?.[i.id]?.name : runeNames?.[i.id]?.name) ?? i.id;
  if (f.q.trim()) items = items.filter((i) => matchesQuery(nameOf(i), f.q));
  const key = (i: Item): number | string | null => {
    switch (f.sort) {
      case 'name': return nameOf(i);
      case 'pick': return i.seen ? i.taken / i.seen : null;
      case 'takenAvg': return i.takenAvg;
      case 'passedAvg': return i.passedAvg;
      case 'diff': return welch(i)?.diff ?? null;
      case 'players': return i.takenPlayers;
      case 'final': return i.finalN;
      case 'tier': return cards?.[i.id]?.tier ?? null;
      case 'trend': return i.series.length > 1 ? latestAvg(i.series) : null;
      default: return i.taken;
    }
  };
  return sortRows(items, f.sort, f.dir, key, (i) => evidenceOf(i) === 'insufficient', (a, z) => z.taken - a.taken || a.id.localeCompare(z.id));
}

// ── Heroes, tribes, Ancients: every one in the roster, not only the ones with games ────────────────────────────
export type TrendKind = 'hero' | 'tribe' | 'ancient';
export interface TrendRow { id: string; games: number; avgPlacement: number | null; top4Rate: number | null; series: TrendItem['series'] }
export const trendKindOf = (v: BalView): TrendKind => (v === 'heroes' ? 'hero' : v === 'tribes' ? 'tribe' : 'ancient');

/** Who a trend view lists even with no game: the chosen set's playable heroes / tribes ("All sets": every lobby hero,
 *  every set's tribes), and every Ancient. Falls back to the live set's lists when the long names are not in yet. */
export function rosterFor(kind: TrendKind, names: GameNames | null, game: GameData | null, set: string): string[] {
  if (kind === 'ancient') return Object.keys(names?.ancients ?? {});
  if (kind === 'hero') return (set ? names?.setHeroes?.[set] : names?.allHeroes) ?? game?.activeHeroes ?? [];
  const tribes = set ? names?.setTribes?.[set] : names?.setTribes ? [...new Set(Object.values(names.setTribes).flat())] : undefined;
  return tribes ?? game?.activeTribes ?? [];
}

/** The server's rows plus a zero row for every roster entry with no game (dimmed: insufficient evidence), sorted. A row
 *  the server sends that is not in the roster (an archived hero's old games) is kept. */
export function trendRowsFor(rows: TrendItem[], roster: string[], f: Pick<BalFilter, 'sort' | 'dir'>, field: number | null, nameOf: (id: string) => string): TrendRow[] {
  const out: TrendRow[] = rows.map((r) => ({ ...r }));
  const have = new Set(out.map((r) => r.id));
  for (const id of roster) if (!have.has(id)) { have.add(id); out.push({ id, games: 0, avgPlacement: null, top4Rate: null, series: [] }); }
  const key = (r: TrendRow): number | string | null => {
    switch (f.sort) {
      case 'name': return nameOf(r.id);
      case 'avg': return r.games ? r.avgPlacement : null;
      case 'vs': return r.games && r.avgPlacement != null && field != null ? field - r.avgPlacement : null;
      case 'top4': return r.games ? r.top4Rate : null;
      case 'trend': return latestAvg(r.series);
      default: return r.games;
    }
  };
  return sortRows(out, f.sort, f.dir, key, (r) => r.games < LOW_SAMPLE, (a, z) => z.games - a.games || a.id.localeCompare(z.id));
}

/** The rollup keeps up to 10 distinct players a day, so the count is exact below 10 (all the 3 / 5-player gates need). */
export const playersText = (n: number): string => (n >= 10 ? '10+' : int(n));

// ── Render ───────────────────────────────────────────────────────────────────────────────────────────────────
const EVIDENCE_LABEL: Record<Evidence, string> = { insufficient: 'Insufficient evidence', candidate: 'Candidate', supported: 'Supported' };

/** A sortable header: a real button (keyboard reachable), aria-sort on the active column, the arrow drawn by CSS. */
const sortTh = (f: Pick<BalFilter, 'sort' | 'dir'>, key: string, label: string): string =>
  `<th${f.sort === key ? ` aria-sort="${f.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-bsort="${key}">${label}</button></th>`;

/** The display name a trend row sorts by (the same name its cell prints). */
export function trendNameOf(kind: TrendKind, c: Pick<Ctx, 'game' | 'names'>): (id: string) => string {
  return (id) => (kind === 'hero' ? c.game?.heroes[id]?.name : kind === 'tribe' ? c.game?.tribes[id]?.name : c.names?.ancients[id]?.name) ?? titleCase(id);
}

/** Heroes tab: a row opens that hero's Ancient picks under it (owner 2026-12-01, `openHero`). */
export interface HeroOpen { ancients: AncientsData | null; openHero: string | null }

function trendTable(kind: TrendKind, rows: TrendRow[], b: BalanceData, c: Ctx, f: BalFilter, ho?: HeroOpen): string {
  const lead = (id: string) => kind === 'hero' ? c.heroCell(id) : kind === 'tribe' ? c.tribeCell(id)
    : `<span class="dk-hero">${c.names?.ancients[id]?.art ? c.img(c.names.ancients[id]!.art!, 'dk-icon', 36) : ''}<span class="dk-heroname">${esc(c.names?.ancients[id]?.name ?? titleCase(id))}</span></span>`;
  if (rows.length === 0) return '<p class="dk-empty">Nothing in this range.</p>';
  const field = b.field.avg;
  const none = '<span class="dk-sub">n/a</span>';
  return `<div class="dk-tablewrap"><table class="dk-baltable dk-trendtable"><thead><tr>${sortTh(f, 'name', kind === 'hero' ? 'Hero' : kind === 'tribe' ? 'Final-board tribe' : 'Ancient')}${sortTh(f, 'games', 'Games')}${sortTh(f, 'avg', 'Avg place')}${sortTh(f, 'vs', 'vs field')}${sortTh(f, 'top4', 'Top 4')}${sortTh(f, 'trend', `Avg place per ${b.trendBucket} <span class="dk-sub">(up is better)</span>`)}</tr></thead><tbody>${rows.map((r) => {
    const d = field == null || r.avgPlacement == null || !r.games ? null : field - r.avgPlacement;
    const open = kind === 'hero' && ho?.openHero === r.id;
    const rowAttr = kind === 'hero' && ho ? ` data-hhero="${esc(r.id)}" aria-expanded="${open}" tabindex="0"` : '';
    return `<tr class="${r.games < LOW_SAMPLE ? 'low' : ''}${rowAttr ? ' dk-heroopen' : ''}"${rowAttr}><td>${lead(r.id)}</td><td class="dk-num">${int(r.games)}</td><td>${r.games ? place(r.avgPlacement) : none}</td>
      <td>${d == null ? none : `<span class="dk-drift ${d > 0 ? 'pos' : 'neg'}">${d > 0 ? '+' : ''}${d.toFixed(2)}</span>`}</td><td>${r.games ? pct(r.top4Rate) : none}</td><td>${r.series.length ? trendSpark(r.series, 140) : '<span class="dk-sub">no games in this range</span>'}</td></tr>${open && ho ? renderHeroAncients(ho.ancients, r.id, c, field, 6) : ''}`;
  }).join('')}</tbody></table></div>`;
}

/** The card / rune table's rows alone (re-rendered by themselves while typing in the search, so the field keeps focus). */
export function itemBody(view: BalView, items: Item[], f: BalFilter, c: Ctx, cards: Record<string, CardMeta> | undefined): string {
  const rune = view === 'runes';
  if (items.length === 0) {
    const what = BAL_VIEW_LABEL[view].toLowerCase();
    return `<tr><td colspan="${rune ? 8 : 9}" class="dk-sub">${f.q.trim() ? `No ${what} match that search.` : `No ${what} with ${f.min}+ observations under these filters.`}</td></tr>`;
  }
  const lead = (id: string) => {
    if (rune) { const n = c.names?.runes[id]; return `<span class="dk-hero">${n?.art ? c.img(n.art, 'dk-icon', 36) : ''}<span class="dk-heroname">${esc(n?.name ?? titleCase(id))}</span></span>`; }
    const m = cards?.[id];
    const tribes = m ? [m.tribe, m.tribe2].filter((t): t is string => !!t && t !== 'neutral') : [];
    return `<span class="dk-hero">${m?.art ? c.img(m.art, 'dk-icon', 36) : ''}<span class="dk-cardwho"><span class="dk-heroname">${esc(m?.name ?? id)}</span>
      <span class="dk-sub">${m ? `Tier ${m.tier}${tribes.length ? ` · ${tribes.map((t) => esc(titleCase(t))).join(' / ')}` : ''}` : 'not in this build'}</span></span></span>`;
  };
  const maxPick = Math.max(...items.map((i) => (i.seen ? i.taken / i.seen : 0)));
  return items.map((i) => {
    const v = verdictOf(i);
    const pick = i.seen ? i.taken / i.seen : null;
    return `<tr class="${v.evidence === 'insufficient' ? 'low' : ''}"><td>${lead(i.id)}</td><td class="dk-num">${int(i.taken)} <span class="dk-sub">of ${int(i.seen)}</span></td>
      <td><span class="bar">${pct(pick)}${miniBar(pick, maxPick)}</span></td><td>${playersText(i.takenPlayers)}</td>
      <td>${place(i.takenAvg)}</td><td>${place(i.passedAvg)} <span class="dk-sub">n ${int(i.passed)}</span></td>
      <td><span class="dk-verdict ${v.cls}">${esc(v.text)}</span><span class="dk-ev ${v.evidence}">${EVIDENCE_LABEL[v.evidence]}</span></td>
      ${rune ? '' : `<td>${i.finalN ? `${int(i.finalN)} <span class="dk-sub">avg ${place(i.finalAvg)}${i.finalGolden ? ` · ${int(i.finalGolden)} golden` : ''}</span>` : '<span class="dk-sub">none</span>'}</td>`}
      <td>${i.series.length > 1 ? trendSpark(i.series, 120) : '<span class="dk-sub">under 10 runs</span>'}</td></tr>`;
  }).join('');
}

function itemTable(view: BalView, items: Item[], f: BalFilter, c: Ctx, cards: Record<string, CardMeta> | undefined): string {
  const rune = view === 'runes';
  const takenWord = rune ? 'Picked' : 'Taken';
  return `<div class="dk-tablewrap"><table class="dk-baltable"><thead><tr>${sortTh(f, 'name', rune ? 'Rune' : 'Card')}${sortTh(f, 'taken', `${takenWord} runs`)}${sortTh(f, 'pick', rune ? 'Pick rate' : 'Take rate')}${sortTh(f, 'players', 'Players')}${sortTh(f, 'takenAvg', `Avg place ${takenWord.toLowerCase()}`)}${sortTh(f, 'passedAvg', `Avg place ${rune ? 'skipped' : 'passed'}`)}${sortTh(f, 'diff', 'Raw association at equal access')}${rune ? '' : sortTh(f, 'final', 'On final board')}${sortTh(f, 'trend', `${takenWord} per bucket`)}</tr></thead><tbody id="bal-body">${itemBody(view, items, f, c, cards)}</tbody></table></div>`;
}

/** Cards and runes come from the nightly rollup (one UTC day at a time) plus today live: say which days that covers when
 *  the history is still filling (null = nothing rolled up yet), so a thin read is never mistaken for a quiet game. */
export function rollupNote(b: Pick<BalanceData, 'rolledThrough' | 'rolledFrom' | 'to'>, f: Pick<BalFilter, 'view'>): string {
  if (f.view !== 'minions' && f.view !== 'spells' && f.view !== 'runes') return '';
  if (!b.rolledThrough) return '<div class="dk-note dk-warn"><b>Card and rune history is still being rolled up.</b> Only today shows for now; the nightly job adds up to 14 past days a night.</div>';
  // behind = the last rolled-up day is before the day before the range end (the nightly run fills yesterday at 03:47 UTC)
  if (b.rolledThrough < minusDays(b.to, 1)) return `<div class="dk-note dk-warn"><b>Card and rune history covers ${esc(b.rolledFrom ?? '?')} to ${esc(b.rolledThrough)} (UTC) plus today</b>; the days after that fill in nightly (up to 14 a night).</div>`;
  return '';
}

/** The rows a card / rune view shows under its filters (the page's render and the live search share it). */
export function balanceItems(b: BalanceData, c: Pick<Ctx, 'names'>, f: BalFilter, set: string): Item[] {
  const setCards = set ? c.names?.setCards?.[set] ?? null : null;
  return rowsFor(b, f, c.names?.cards, setCards, c.names?.runes);
}

export function renderBalance(b: BalanceData, c: Ctx, f: BalFilter, opts: { set: string; liveSet: string; tiers?: TierCurveData | null; ancients?: AncientsData | null; ancSort?: AncSort; openHero?: string | null }): string {
  const cards = c.names?.cards;
  const sets = c.names?.sets ?? {};
  const isCard = f.view === 'minions' || f.view === 'spells';
  const isItem = isCard || f.view === 'runes';
  const tribes = Object.keys(c.game?.tribes ?? {}).filter((t) => t !== 'neutral');
  const select = (id: string, label: string, opts2: Array<[string, string]>, cur: string) =>
    `<label class="dk-field"><span class="dk-label">${label}</span><select class="dk-well" id="${id}">${opts2.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const items = isItem ? balanceItems(b, c, f, opts.set) : [];
  const trendKind = trendKindOf(f.view);
  const trends = isItem ? [] : trendRowsFor(b.trends[trendKind] ?? [], rosterFor(trendKind, c.names, c.game, opts.set), f, b.field.avg, trendNameOf(trendKind, c));
  const ho: HeroOpen | undefined = opts.ancSort ? { ancients: opts.ancients ?? null, openHero: opts.openHero ?? null } : undefined;
  const body = isItem ? itemTable(f.view, items, f, c, cards)
    : trendTable(trendKind, trends, b, c, f, ho) + (f.view === 'ancients' && opts.ancSort ? renderAncientsByHero(opts.ancients ?? null, c, opts.ancSort, b.field.avg) : '');
  const method = f.view === 'runes'
    ? 'Runs that picked the rune against runs offered it at the forge that skipped it (equal forge access).'
    : isCard ? 'Runs that took the card (shop or Discover) against runs whose shop or Discovers showed it and passed (equal access). One observation per run.'
      : f.view === 'tribes' ? 'Every ranked game by the tribe that holds a majority of the final board, against the field. No majority is a Menagerie. Games recorded before the 2026-12-10 rule use the old biggest-tribe label.' : 'Every game with it, against the field.';
  const minLabel = (n: number): [string, string] => [String(n), n === 0 ? (isCard && opts.set ? 'Any (every card in the set)' : 'Any') : `${n}+ runs`];
  return `
    ${rollupNote(b, f)}
    <div class="dk-note dk-in"><b>Association, not causation.</b> ${esc(method)} These are raw associations: not adjusted for the round the card was offered or the shop tier
      (the in-game Balance Report does that from each run's replay). Read a difference only when the evidence is Candidate or Supported and the interval clears zero.
      Lower place is better; "better" means the takers finished higher.</div>
    <div class="dk-filterrow dk-balfilters">
      <div class="dk-field"><span class="dk-label">Mode</span><div class="dk-tabs" id="bal-mode" role="group" aria-label="Mode">${BAL_MODES.map(([v, l]) => `<button type="button" class="dk-tab" data-v="${v}" aria-pressed="${v === b.mode}">${l}</button>`).join('')}</div></div>
      ${select('bal-set', 'Set', [['', 'All sets'], ...Object.entries(sets).map(([id, s]): [string, string] => [id, `${s.name}${id === opts.liveSet ? ' (live)' : ''}`])], opts.set)}
      ${isCard ? select('bal-tribe', 'Tribe', [['', 'Any tribe'], ...tribes.map((t): [string, string] => [t, c.game?.tribes[t]?.name ?? titleCase(t)]), ['neutral', 'Neutral']], f.tribe) : ''}
      ${isCard ? select('bal-tier', 'Tier', [['0', 'Any tier'], ...[...new Set(Object.values(cards ?? {}).map((m) => m.tier))].sort((a, z) => a - z).map((t): [string, string] => [String(t), `Tier ${t}`])], String(f.tier)) : ''}
      ${isItem ? select('bal-min', 'Min sample', [0, 5, 10, 20, 50].map(minLabel), String(f.min)) : ''}
      ${isItem ? `<label class="dk-field pl-search"><span class="dk-label">Search</span><input class="dk-well" type="search" id="bal-q" value="${esc(f.q)}" maxlength="40" placeholder="${f.view === 'runes' ? 'Rune name' : 'Card name'}" autocomplete="off" /></label>` : ''}
    </div>
    <div class="dk-stats dk-stats-4">
      ${stat('Lobby runs read', int(b.runs), 'Run telemetry: cards and runes')}
      ${stat('Career games read', int(b.games), 'Heroes, tribes, Ancients, final boards')}
      ${stat('Field average place', place(b.field.avg), `Top 4 ${pct(b.field.top4)} of runs`)}
      ${isItem
        ? stat(`${BAL_VIEW_LABEL[f.view]} shown`, `<span id="bal-shown">${int(items.length)}</span>`, `<span id="bal-enough">${int(items.filter((i) => evidenceOf(i) !== 'insufficient').length)}</span> with enough evidence`)
        : stat(`${BAL_VIEW_LABEL[f.view]} listed`, int(trends.length), `${int(trends.filter((r) => r.games > 0).length)} with a game in range`)}
    </div>
    ${opts.tiers !== undefined ? section('Shop tier by round', `${esc(BAL_MODES.find(([v]) => v === b.mode)?.[1] ?? b.mode)} · ${esc(opts.set ? sets[opts.set]?.name ?? opts.set : 'all sets')}`, renderTierCurve(opts.tiers, c.chartWidth)) : ''}
    ${section('Balance', `${esc(BAL_MODES.find(([v]) => v === b.mode)?.[1] ?? b.mode)} · ${esc(opts.set ? sets[opts.set]?.name ?? opts.set : 'all sets')} · dim rows: insufficient evidence`,
      `<div class="dk-tabs" id="bal-view" role="group" aria-label="Balance view">${BAL_VIEWS.map((v) => `<button type="button" class="dk-tab" data-v="${v}" aria-pressed="${v === f.view}">${BAL_VIEW_LABEL[v]}</button>`).join('')}</div>${body}`)}`;
}
