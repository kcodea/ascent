// THE COSMETICS PART (owner ask 2026-12-06: "track pack opens, what cosmetics are most and least owned and equipped").
// One read, /api/cosmetics (public.analytics_cosmetics): the packs in the range, and every catalog item's owners and
// equips right now. The pure helpers at the top are unit tested (cosmetics.test.ts); the page is HTML strings in the
// dash's kit, like sections.ts (no inline styles: the CSP forbids them).
import { lines } from './charts';
import { bucketLabel, esc, int, pct, titleCase } from './format';
import { barList, legend, section, stat, type Ctx } from './sections';
import type { CosmeticItem, CosmeticsData } from './types';

/** How many rows each ranking shows. */
export const RANK_ROWS = 12;
/** The category filter's "every category" value. */
export const ALL = 'all';

/** The items in `cat` (or every item). */
export const inCategory = (items: readonly CosmeticItem[], cat: string): CosmeticItem[] =>
  cat === ALL ? [...items] : items.filter((i) => i.category === cat);

/** Most owned: by owners, then equips, then id. */
export const mostOwned = (items: readonly CosmeticItem[], n = RANK_ROWS): CosmeticItem[] =>
  [...items].sort((a, b) => b.owners - a.owners || b.equipped - a.equipped || a.id.localeCompare(b.id)).slice(0, n);

/** Least owned: fewest owners first. Secret items (hidden achievement titles) are left out: nobody can aim for them. */
export const leastOwned = (items: readonly CosmeticItem[], n = RANK_ROWS): CosmeticItem[] =>
  items.filter((i) => i.rarity !== 'secret')
    .sort((a, b) => a.owners - b.owners || a.equipped - b.equipped || a.id.localeCompare(b.id)).slice(0, n);

/** Most equipped: players wearing it now (only items someone wears). */
export const mostEquipped = (items: readonly CosmeticItem[], n = RANK_ROWS): CosmeticItem[] =>
  items.filter((i) => i.equipped > 0)
    .sort((a, b) => b.equipped - a.equipped || b.owners - a.owners || a.id.localeCompare(b.id)).slice(0, n);

/** Least equipped: items people OWN but don't wear. The lowest wear rate first, then the most owners (more owners and
 *  still unworn says more), so an item nobody owns never shows here (that is "least owned"). */
export const leastEquipped = (items: readonly CosmeticItem[], n = RANK_ROWS): CosmeticItem[] =>
  items.filter((i) => i.owners > 0)
    .sort((a, b) => a.equipped / a.owners - b.equipped / b.owners || b.owners - a.owners || a.id.localeCompare(b.id)).slice(0, n);

/** One row per category: items, how many any player owns, total copies owned, players wearing one. */
export function byCategory(items: readonly CosmeticItem[]): Array<{ category: string; items: number; ownedAny: number; copies: number; equipped: number }> {
  const m = new Map<string, { category: string; items: number; ownedAny: number; copies: number; equipped: number }>();
  for (const i of items) {
    const r = m.get(i.category) ?? { category: i.category, items: 0, ownedAny: 0, copies: 0, equipped: 0 };
    r.items += 1;
    if (i.owners > 0) r.ownedAny += 1;
    r.copies += i.owners;
    r.equipped += i.equipped;
    m.set(i.category, r);
  }
  return [...m.values()].sort((a, b) => b.copies - a.copies || a.category.localeCompare(b.category));
}

/** A pack look's display name: "rarity-epic" -> "Epic", "category-minion_skin" -> "Minion Skin", "themed-watercolor" -> "Watercolor". */
export const lookName = (id: string): string => titleCase(id.replace(/^(rarity|category|themed)-/, ''));
/** The pack look's kind as a word. */
export const LOOK_KIND: Record<string, string> = { rarity: 'Rarity pack', category: 'Category pack', themed: 'Themed pack' };
/** Where a pack came from (`packs.source` before the first colon). */
export const SOURCE_LABEL: Record<string, string> = { shop: 'Bought in the shop', free: 'Free shop pack', reward: 'Reward', level: 'Level up', welcome: 'Welcome gift' };
const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'ancient', 'secret'];

/** Packs by look, sorted by its headings (owner 2026-12-27). The first press reads high to low for a number and A to Z for words. */
export type LookKey = 'name' | 'kind' | 'opened' | 'bought' | 'spent';
export interface LookSort { key: LookKey; dir: 1 | -1 }
export const LOOK_COLS: ReadonlyArray<[LookKey, string]> = [['name', 'Pack'], ['kind', 'Kind'], ['opened', 'Opened'], ['bought', 'Bought'], ['spent', 'Aether spent']];
export const nextLookSort = (s: LookSort, key: LookKey): LookSort =>
  s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'name' || key === 'kind' ? 1 : -1 };
type Look = CosmeticsData['packs']['byLook'][number];
const lookKind = (l: Look): string => LOOK_KIND[l.kind] ?? titleCase(l.kind);
export function sortLooks(looks: readonly Look[], s: LookSort): Look[] {
  const by = (a: Look, b: Look): number => s.key === 'name' ? lookName(a.id).localeCompare(lookName(b.id)) : s.key === 'kind' ? lookKind(a).localeCompare(lookKind(b)) : a[s.key] - b[s.key];
  return [...looks].sort((a, b) => s.dir * by(a, b) || b.opened - a.opened || lookName(a.id).localeCompare(lookName(b.id)));
}

export interface CosmeticsView { category: string; looks: LookSort }

export function renderCosmetics(d: CosmeticsData, c: Ctx, v: CosmeticsView): string {
  const p = d.packs;
  const name = (id: string) => c.names?.cosmetics[id]?.name ?? titleCase(id);
  const labels = p.series.map((x) => bucketLabel(x.t, d.bucket));
  const halfW = Math.round(c.chartWidth / 2 - 12) < 300 ? c.chartWidth : Math.round(c.chartWidth / 2 - 12);

  const looks = p.byLook.length === 0 ? '<p class="dk-empty">No packs in this range.</p>'
    : `<div class="dk-tablewrap"><table class="dk-sorttable"><thead><tr>${LOOK_COLS.map(([k, label]) => `<th${k === v.looks.key ? ` aria-sort="${v.looks.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-lsort="${k}">${label}</button></th>`).join('')}</tr></thead><tbody>${sortLooks(p.byLook, v.looks).map((l) =>
      `<tr><td>${esc(lookName(l.id))}</td><td><span class="dk-sub">${esc(lookKind(l))}</span></td><td class="dk-num">${int(l.opened)}</td><td class="dk-num">${int(l.bought)}</td><td class="dk-num">${int(l.spent)}</td></tr>`).join('')}</tbody></table></div>`;
  const rarities = [...p.byRarity].sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity));

  const items = inCategory(d.items, v.category);
  const cats = byCategory(d.items);
  const chips = `<div class="dk-tabs" id="cos-cat" role="group" aria-label="Category">${[ALL, ...cats.map((x) => x.category)].map((k) =>
    `<button type="button" class="dk-tab" data-v="${esc(k)}" aria-pressed="${k === v.category}">${k === ALL ? 'All' : esc(titleCase(k))}</button>`).join('')}</div>`;
  const rank = (rows: CosmeticItem[], right: (i: CosmeticItem) => string, empty: string) => rows.length === 0 ? `<p class="dk-empty">${esc(empty)}</p>`
    : `<ol class="dk-rank">${rows.map((i) => `<li><span class="dk-rankname">${esc(name(i.id))} <span class="dk-sub">${esc(titleCase(i.category))} · ${esc(titleCase(i.rarity))}</span></span><span class="dk-num">${right(i)}</span></li>`).join('')}</ol>`;
  const owners = (i: CosmeticItem) => `${int(i.owners)} <span class="dk-sub">owners</span>`;
  const wearing = (i: CosmeticItem) => `${int(i.equipped)} <span class="dk-sub">wearing</span>`;
  const rate = (i: CosmeticItem) => `${int(i.equipped)}/${int(i.owners)} <span class="dk-sub">wear it</span>`;
  const catTable = `<div class="dk-tablewrap"><table><thead><tr><th>Category</th><th>Items</th><th>Owned by anyone</th><th>Copies owned</th><th>Equipped</th></tr></thead><tbody>${cats.map((x) =>
    `<tr><td>${esc(titleCase(x.category))}</td><td class="dk-num">${int(x.items)}</td><td>${int(x.ownedAny)} <span class="dk-sub">${x.items ? pct(x.ownedAny / x.items, 0) : ''}</span></td><td class="dk-num">${int(x.copies)}</td><td class="dk-num">${int(x.equipped)}</td></tr>`).join('')}</tbody></table></div>`;

  return `
    <div class="dk-stats dk-stats-4">
      ${stat('Packs opened', int(p.opened), `${int(p.openers)} players opened one`)}
      ${stat('Packs bought', int(p.bought), `${int(p.made)} packs made in all`)}
      ${stat('Aether spent', int(p.spent), 'On packs made in this range')}
      ${stat('Duplicates', p.cards ? pct(p.duplicates / p.cards, 0) : 'n/a', `${int(p.duplicates)} of ${int(p.cards)} cards · ${int(p.sealedNow)} packs still sealed`)}
    </div>
    ${section(`Packs per ${d.bucket}`, '', `${legend([[1, 'Opened'], [3, 'Bought']])}<div class="dk-chart">${lines(labels, [
      { label: 'Opened', values: p.series.map((x) => x.opened), slot: 1 },
      { label: 'Bought', values: p.series.map((x) => x.bought), slot: 3, area: false }], c.chartWidth)}</div>`)}
    <div class="dk-split">
      ${section('Packs by look', 'Opened and bought in this range', looks)}
      <div class="dk-col">
        ${section('Where packs came from', 'Packs made in this range', p.bySource.length ? barList(p.bySource.map((s) => ({ label: SOURCE_LABEL[s.source] ?? titleCase(s.source), n: s.made })), 'packs') : '<p class="dk-empty">No packs in this range.</p>')}
        ${section('Cards pulled by rarity', 'From packs opened in this range', rarities.length ? barList(rarities.map((r) => ({ label: `${titleCase(r.rarity)} · ${r.cards ? pct(r.duplicates / r.cards, 0) : ''} dupes`, n: r.cards })), 'cards') : '<p class="dk-empty">No cards pulled in this range.</p>')}
      </div>
    </div>
    <div class="dk-stats dk-stats-3">
      ${stat('Players with cosmetics', int(d.players.owners), 'Own at least one, right now')}
      ${stat('Players wearing one', int(d.players.equippers), 'Anything equipped, titles included')}
      ${stat('Catalog items', int(d.items.length), `${int(d.items.filter((i) => i.owners > 0).length)} owned by someone`)}
    </div>
    ${section('Owned and equipped', 'Right now, not the range · titles count as equipped when worn', chips)}
    <div class="dk-split">
      ${section('Most owned', '', rank(mostOwned(items), owners, 'Nothing owned yet.'))}
      ${section('Least owned', 'Secret titles left out', rank(leastOwned(items), owners, 'Nothing in this category.'))}
    </div>
    <div class="dk-split">
      ${section('Most equipped', '', rank(mostEquipped(items), wearing, 'Nothing equipped yet.'))}
      ${section('Least equipped', 'Owned, but the fewest wear it', rank(leastEquipped(items), rate, 'Nothing owned yet.'))}
    </div>
    ${section('By category', '', catTable)}`;
}
