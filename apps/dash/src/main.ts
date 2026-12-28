import './styles.css';
import { lines, miniBar, sparkline, stackedBars } from './charts';
import { MODE_ART, MODE_LABEL, SERIES, bucketLabel, divisionLabel, medalOfDivision, dateIn, esc, int, place, pct, seriesValues, shortDay, titleCase, topHalfLabel } from './format';
import { LIVE_POLL_MS, customRange, isLive, parseHash, presetRange, rangePhrase, toHash, type Preset, type Range } from './range';
import type { TierCurveData, AncientsData, BalanceData, Breakdown, CosmeticsData, FunData, GameData, GameMode, GameNames, HealthData, HeroRow, LiveData, Overview, PlayerData, PlayersData, ProgressionData, RosterData, SocialData, TribeRow } from './types';
import { DEFAULT_FILTER, balanceItems, defaultSort, evidenceOf, itemBody, nextSort, renderBalance, type BalFilter, type BalView } from './balance';
import { DEFAULT_ANC_SORT, nextAncSort, type AncMetric, type AncSort } from './ancientsByHero';
import { PLAYER_TABS, PLAYER_TAB_LABEL, SECTIONS, SECTION_LABEL, playerTabOfHash, renderHealth, renderPlayers, renderProgression, sectionOfHash, withSection, type PlayerTab, type Section } from './sections';
import { showModeration, wireModeration } from './moderation';
import { viewOfHash, withView, type View } from './modLogic';
import { DEFAULT_ROSTER, firstDir, renderPlayer, renderRoster, rosterBody, type ModeFilter, type PlayersCtx, type RosterKey, type RosterState } from './players';
import { renderFun, renderHighlights, renderLive } from './views';
import { ALL, nextLookSort, renderCosmetics, type LookKey, type LookSort } from './cosmetics';
import { copyText, saveCard, type ArtUrl } from './shareCard';
import type { Insight } from './fun';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const TZ = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();
const today = (): string => dateIn(TZ);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const playerOfHash = (hash: string): string | null => {
  const p = (new URLSearchParams(hash.replace(/^#/, '')).get('player') ?? '').toLowerCase();
  return UUID.test(p) ? p : null;
};

const initial = parseHash(location.hash, today());
const state = {
  game: null as GameData | null,
  overview: null as Overview | null,
  breakdown: null as Breakdown | null,
  range: initial.range as Range,
  patch: initial.build,
  heroMode: 'ranked' as GameMode,
  heroBand: 'all',
  heroSort: { key: 'games' as keyof HeroRow | 'offer', dir: -1 },
  tribeMode: 'ranked' as GameMode,
  sample: false,
  updatedAt: 0,
  seq: 0, // the newest request; an older answer that lands late is dropped
  sec: sectionOfHash(location.hash) as Section,
  ptab: playerTabOfHash(location.hash) as PlayerTab,
  names: null as GameNames | null,
  part: {} as {
    players?: PlayersData; social?: SocialData; progression?: ProgressionData; health?: HealthData; balance?: BalanceData;
    live?: LiveData; roster?: RosterData; fun?: FunData; cosmetics?: CosmeticsData;
    /** The Balance tab's Ancient picks per hero (its own read; null = it failed or is not deployed, the tab still shows). */
    ancients?: AncientsData | null;
    tiers?: TierCurveData | null;
  },
  bal: { ...DEFAULT_FILTER } as BalFilter,
  /** Each Balance view's last sort, kept for the session (the dashboard stores nothing in the browser). */
  balSorts: {} as Partial<Record<BalView, { sort: string; dir: number }>>,
  balMode: 'ranked',
  balSet: null as string | null, // null = not chosen yet: the live set once the game data is in; '' = all sets
  /** Ancient picks by hero: what each cell shows and the grid's sort; the Heroes-tab row that is open (owner 2026-12-01). */
  ancSort: { ...DEFAULT_ANC_SORT } as AncSort,
  /** The Cosmetics part's category filter (local; the read carries every item). */
  cosCat: ALL as string,
  looks: { key: 'opened', dir: -1 } as LookSort,
  openHero: null as string | null,
  roster: { ...DEFAULT_ROSTER } as RosterState,
  player: { id: playerOfHash(location.hash), data: null as PlayerData | null, seq: 0 },
  funKey: '', // the range the fun stats were read for (the Overview's Highlights reuse them)
  animate: true, // the next render that has data plays the one-shot entrance
};
/** The insights on screen, by id, for their Save image and Copy buttons. */
const insights = new Map<string, Insight>();

// ── The game's names + art (public/game-data.json, from scripts/sync-game.mts) ──────────────────────────────
const heroName = (id: string): string => state.game?.heroes[id]?.name ?? titleCase(id);
const tribeName = (id: string): string => state.game?.tribes[id]?.name ?? titleCase(id);
const img = (src: string, cls: string, size: number, eager = false): string =>
  `<img class="${cls}" src="${esc(src)}" alt="" width="${size}" height="${size}" decoding="async"${eager ? '' : ' loading="lazy"'} />`;

function heroCell(id: string): string {
  const art = state.game?.heroes[id]?.art;
  return `<span class="dk-hero"><span class="portring"><span class="hero">${art ? img(art, '', 48) : ''}</span></span><span class="dk-heroname">${esc(heroName(id))}</span></span>`;
}
function tribeCell(id: string): string {
  const icon = state.game?.tribes[id]?.icon ?? ''; // static SVG markup generated from the game's own Icon set
  return `<span class="dk-tribe tr-${esc(id.replace(/[^a-z0-9_-]/gi, ''))}"><span class="dk-tglyph">${icon}</span>${esc(tribeName(id))}</span>`;
}
const medalArt = (medal: string): string | undefined => state.game?.medals[medal];
const artUrl: ArtUrl = (art) => {
  if (!art) return null;
  if (art.startsWith('fun:')) { const k = art.slice(4); return state.game?.fun?.[k] ?? `/art/fun/${k}.webp`; }
  if (art.startsWith('minion:')) { const id = art.slice(7); return state.names?.minions?.[id]?.art ?? state.names?.cards?.[id]?.art ?? null; }
  return null;
};
const minionName = (id: string): string => state.names?.minions?.[id]?.name ?? state.names?.cards?.[id]?.name ?? titleCase(id);
const rangeLabel = (): string => {
  const p = rangePhrase(state.range, shortDay);
  return p.charAt(0).toUpperCase() + p.slice(1);
};

function playersCtx(el: HTMLElement): PlayersCtx {
  return {
    game: state.game, names: state.names, heroCell, tribeCell, img, chartWidth: Math.max(280, el.clientWidth - 48),
    divName: (d) => (d == null ? 'Unranked' : divisionLabel(d, state.game?.divisions)),
    medalArt: (d) => (d == null ? null : state.game?.medals[medalOfDivision(d)] ?? null),
    artUrl, minionName, rangeLabel: rangeLabel(),
    keep: (list) => { for (const x of list) insights.set(x.id, x); },
  };
}

// ── Data ─────────────────────────────────────────────────────────────────────────────────────────────────
const ERROR_TEXT: Record<number, string> = {
  400: 'That player id is not valid.',
  401: 'Not signed in through Cloudflare Access (or the login expired). Reload the page to sign in again.',
  403: 'This account is not on the dashboard allow-list.',
  500: 'The dashboard is not configured yet. See apps/dash/README.md for the secrets it needs.',
  502: 'The database did not answer. Try Refresh in a minute.',
};

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { accept: 'application/json' }, credentials: 'same-origin' });
  if (res.headers.get('x-dash-fixture') === '1') state.sample = true;
  if (!res.ok) throw Object.assign(new Error(ERROR_TEXT[res.status] ?? `Request failed (${res.status}).`), { status: res.status });
  return (await res.json()) as T;
}

function showError(e: unknown): void {
  const el = $('error');
  el.textContent = e instanceof Error ? e.message : 'Something went wrong.';
  el.hidden = false;
}

/** The long name lists (runes, Ancients, achievements, cosmetics, titles, cards, minions): fetched once, on first need. */
let namesLoading: Promise<void> | null = null;
function loadNames(): Promise<void> {
  if (state.names) return Promise.resolve();
  namesLoading ??= getJson<GameNames>('/game-names.json').then((n) => { state.names = n; }, () => { state.names = null; namesLoading = null; });
  return namesLoading;
}

async function loadGame(): Promise<void> {
  try {
    state.game = await getJson<GameData>('/game-data.json');
  } catch {
    state.game = null; // names fall back to the ids; the numbers still show
  }
}

function rangeQuery(): URLSearchParams {
  const q = new URLSearchParams({ to: state.range.to, tz: TZ });
  if (state.range.from) q.set('from', state.range.from); // no from = all time
  return q;
}
const rangeKey = (): string => `${state.range.from ?? ''}|${state.range.to}`;

/** The endpoint the open part reads (the Players part reads one per tab). */
function endpointOf(sec: Section): string {
  if (sec === 'players') return state.ptab === 'roster' ? 'roster' : state.ptab === 'retention' ? 'players' : 'progression';
  return sec;
}

/** The fun stats for the range (the Fun stats part, and the Overview's Highlights). Not re-read by a live poll: it is
 *  the heaviest read here, so it follows Refresh and range changes only. */
async function loadFun(force = false): Promise<void> {
  if (!force && state.part.fun && state.funKey === rangeKey()) return;
  const key = rangeKey();
  const [f] = await Promise.all([getJson<FunData>(`/api/fun?${rangeQuery()}`), loadNames()]);
  if (key !== rangeKey()) return;
  state.part.fun = f;
  state.funKey = key;
}

/**
 * Read the open part. A live range re-reads every LIVE_POLL_MS (the server's cache length); `poll` marks such a re-read,
 * which skips the heavy reads (the players table and the fun stats change slowly and cost the most).
 */
async function refresh(poll = false): Promise<void> {
  const seq = ++state.seq;
  clearTimeout(liveTimer);
  $('error').hidden = true;
  const q = rangeQuery();
  const bq = rangeQuery();
  if (state.patch) bq.set('patch', state.patch);
  const sec = state.sec;
  try {
    if (sec === 'overview') {
      const [o, b] = await Promise.all([getJson<Overview>(`/api/overview?${q}`), getJson<Breakdown>(`/api/breakdown?${bq}`)]);
      if (seq !== state.seq) return;
      state.overview = o;
      state.breakdown = b;
      // the Highlights strip follows once its own read lands (never holds the numbers up)
      if (!poll) void loadFun().then(() => { if (state.sec === 'overview') renderHighlightsStrip(); }).catch(() => undefined);
    } else if (sec === 'live') {
      const [l, s] = await Promise.all([getJson<LiveData>(`/api/live?tz=${encodeURIComponent(TZ)}`), getJson<SocialData>(`/api/social?${q}`), loadNames()]);
      if (seq !== state.seq) return;
      state.part.live = l;
      state.part.social = s;
    } else if (sec === 'fun') {
      if (!poll) await loadFun();
      if (seq !== state.seq) return;
    } else if (!(poll && sec === 'players' && state.ptab === 'roster')) {
      if (sec === 'balance') {
        if (state.balSet == null) state.balSet = state.game?.setId ?? '';
        q.set('mode', state.balMode);
        if (state.balSet) q.set('set', state.balSet);
      }
      const ep = endpointOf(sec);
      // The Balance tab also reads the Ancient picks per hero, beside it (a failure there never holds the tab up).
      const anc = sec === 'balance' ? getJson<AncientsData>(`/api/ancients?${q}`).catch(() => null) : null;
      // ... and the shop tier by round, the same way.
      const tiers = sec === 'balance' ? getJson<TierCurveData>(`/api/tiers?${q}`).catch(() => null) : null;
      const [d, , a, tc] = await Promise.all([getJson<unknown>(`/api/${ep}?${q}`), loadNames(), anc, tiers]);
      if (seq !== state.seq) return;
      (state.part as Record<string, unknown>)[ep] = d;
      if (sec === 'balance') { state.part.ancients = a; state.part.tiers = tc; }
    }
    state.updatedAt = Date.now();
  } catch (e) {
    if (seq !== state.seq) return;
    showError(e);
  }
  render();
  scheduleLive();
  if (state.player.id && !poll) void loadPlayer();
}

// ── Live (a range that reaches today, or the Live part) ─────────────────────────────────────────────────────
let liveTimer = 0;
const live = (): boolean => isLive(state.range, today());
/** Polls: the Live part always (it is about now); every other part while its range reaches today, except the two
 *  heavy reads (the players table, the fun stats), which re-read on Refresh. */
const polls = (): boolean => state.sec === 'live' || (live() && state.sec !== 'fun' && !(state.sec === 'players' && state.ptab === 'roster'));
function scheduleLive(): void {
  clearTimeout(liveTimer);
  $('live').hidden = !polls();
  if (polls() && !document.hidden) liveTimer = window.setTimeout(() => void refresh(true), LIVE_POLL_MS);
}
function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`;
}
function tickUpdated(): void {
  $('updated').textContent = state.updatedAt ? `Updated ${ago(Date.now() - state.updatedAt)}` : '';
}

// ── Headline tiles + series charts (all follow the range) ───────────────────────────────────────────────────
function versus(now: number, before: number | undefined, label: string): string {
  if (before == null) return '';
  const d = now - before;
  return ` · <b>${d >= 0 ? '+' : ''}${int(d)}</b> vs ${esc(label)}`;
}
function previousLabel(r: Range, o: Overview): string {
  if (r.preset === 'today') return 'yesterday so far';
  if (r.preset === 'yesterday') return 'the day before';
  const span = Math.round((Date.parse(o.to) - Date.parse(o.from)) / 86_400_000) + 1;
  return span === 1 ? 'the day before' : `the ${span} days before`;
}

function renderTiles(o: Overview): void {
  const phrase = rangePhrase(state.range, shortDay);
  const prevLbl = previousLabel(state.range, o);
  const w = Math.max(120, Math.round($('tile-games').clientWidth - 48));
  const t = o.totals;
  $('tile-games').innerHTML = `<span class="dk-statlbl">Games · ${esc(phrase)}</span><span class="dk-statval">${int(t.games)}</span>
    <span class="dk-statsub">Finished, every mode${versus(t.games, o.previous?.games, prevLbl)}</span>${sparkline(o.series.map((d) => d.games), w)}`;
  $('tile-accounts').innerHTML = `<span class="dk-statlbl">Accounts active · ${esc(phrase)}</span><span class="dk-statval">${int(t.accounts)}</span>
    <span class="dk-statsub">Distinct, finished a game${versus(t.accounts, o.previous?.accounts, prevLbl)}</span>${sparkline(o.series.map((d) => d.accounts), w)}`;
  // NEW PLAYERS (owner 2026-11-22: "24 new accounts is not correct, we've only had 1"): the headline is accounts whose
  // FIRST finished game falls in the range. Raw sign-ins are not players: the game creates an anonymous guest login for
  // every fresh browser (dev servers, previews, test profiles), and nearly all of them never play. Email sign-ups stay
  // in the small print; guest logins are named as uncounted.
  $('tile-new').innerHTML = `<span class="dk-statlbl">New players · ${esc(phrase)}</span><span class="dk-statval">${int(t.firstGame)}</span>
    <span class="dk-statsub">Finished their first game · <b>${int(t.newEmail)}</b> email sign-up${t.newEmail === 1 ? '' : 's'} · ${int(t.newGuest)} guest logins not counted</span>${sparkline(o.series.map((d) => d.firstGame), w)}`;
}

function renderSeries(o: Overview): void {
  const labels = o.series.map((p) => bucketLabel(p.t, o.bucket));
  const per = o.bucket === 'hour' ? 'hour' : o.bucket;
  $('games-title').textContent = `Games per ${per}`;
  $('accounts-title').textContent = `Accounts per ${per}`;
  $('games-aside').textContent = o.from === o.to ? `${shortDay(o.from)}, every mode` : `${shortDay(o.from)} to ${shortDay(o.to)}, every mode`;
  $('games-legend').innerHTML = SERIES.map((s) => `<span><i class="c${s.slot}"></i>${esc(s.label)}</span>`).join('');
  $('chart-games').innerHTML = stackedBars(labels, o.series.map(seriesValues), SERIES.map((s) => s.slot), Math.max(280, $('chart-games').clientWidth));
  $('accounts-legend').innerHTML = '<span><i class="c1 ln"></i>Active accounts</span><span><i class="c3 ln"></i>First game ever</span>';
  $('chart-accounts').innerHTML = lines(labels, [
    { label: 'Active accounts', values: o.series.map((d) => d.accounts), slot: 1 },
    { label: 'First game ever', values: o.series.map((d) => d.firstGame), slot: 3, dashed: true },
  ], Math.max(280, $('chart-accounts').clientWidth));
}

/** The Overview opens with the range's Highlights (the fun stats' best cards). */
function renderHighlightsStrip(): void {
  const el = $('ov-highlights');
  const f = state.part.fun;
  el.innerHTML = f && state.funKey === rangeKey() ? renderHighlights(f, playersCtx(el), `Highlights · ${rangeLabel()}`) : '';
}

// ── Tooltip ──────────────────────────────────────────────────────────────────────────────────────────────
function tipHtml(chart: 'games' | 'accounts', i: number): string {
  const o = state.overview;
  const d = o?.series[i];
  if (!o || !d) return '';
  const when = esc(bucketLabel(d.t, o.bucket, true));
  if (chart === 'games') {
    const v = seriesValues(d);
    const rows = SERIES.map((s, k) => `<div class="row"><span><i class="c${s.slot}"></i>${esc(s.label)}</span><span>${v[k]}</span></div>`).join('');
    return `<div class="head">${when}: ${d.games} games</div>${rows}`;
  }
  return `<div class="head">${when}</div>
    <div class="row"><span><i class="c1"></i>Active accounts</span><span>${d.accounts}</span></div>
    <div class="row"><span><i class="c3"></i>First game ever</span><span>${d.firstGame}</span></div>
    <div class="row"><span>New email accounts</span><span>${d.newEmail}</span></div>
    <div class="row"><span>New guest accounts</span><span>${d.newGuest}</span></div>`;
}

function wireTips(): void {
  const tip = $('tip');
  for (const chart of ['games', 'accounts'] as const) {
    const el = $(`chart-${chart}`);
    el.addEventListener('pointermove', (ev) => {
      const t = ev.target as Element;
      const i = t instanceof SVGElement && t.dataset.i != null ? Number(t.dataset.i) : NaN;
      if (Number.isNaN(i)) { tip.hidden = true; return; }
      tip.innerHTML = tipHtml(chart, i);
      tip.hidden = false;
      const r = tip.getBoundingClientRect(); // the tip only, once per move; never the chart's layout
      tip.style.left = `${Math.max(8, Math.min(window.innerWidth - r.width - 8, ev.clientX + 14))}px`;
      tip.style.top = `${Math.max(8, ev.clientY - r.height - 12)}px`;
    });
    el.addEventListener('pointerleave', () => { tip.hidden = true; });
  }
  // Any element with a `data-tip` (the heatmap's cells): its text in the same bubble, as plain text.
  document.addEventListener('pointermove', (ev) => {
    const t = ev.target instanceof Element ? ev.target.closest('[data-tip]') : null;
    if (!t) {
      if (tip.dataset.from === 'tip') { tip.hidden = true; tip.dataset.from = ''; }
      return;
    }
    tip.textContent = t.getAttribute('data-tip') ?? '';
    tip.dataset.from = 'tip';
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - r.width - 8, ev.clientX + 14))}px`;
    tip.style.top = `${Math.max(8, ev.clientY - r.height - 12)}px`;
  });
}

// ── Tabs (the kit's flat tabs: the current one white with the gold underline) ───────────────────────────────
function tabs(el: HTMLElement, items: Array<{ value: string; label: string; art?: string }>, current: string): string {
  const pick = items.some((o) => o.value === current) ? current : (items[0]?.value ?? '');
  el.innerHTML = items.map((o) => `<button type="button" class="dk-tab" data-v="${esc(o.value)}" aria-pressed="${o.value === pick}">${o.art ? img(o.art, '', 26, true) : ''}${esc(o.label)}</button>`).join('');
  return pick;
}

// ── Detail ───────────────────────────────────────────────────────────────────────────────────────────────
function renderFilters(b: Breakdown | null): void {
  ($('from') as HTMLInputElement).value = state.range.from ?? state.overview?.from ?? '';
  ($('to') as HTMLInputElement).value = state.range.to;
  ($('from') as HTMLInputElement).max = today();
  ($('to') as HTMLInputElement).max = today();
  for (const btn of $('range-presets').querySelectorAll('button')) btn.setAttribute('aria-pressed', String(btn.dataset.preset === state.range.preset));
  const patches = b?.patches ?? [];
  const items = [{ value: '', label: 'All builds' }, ...patches.map((p) => ({ value: p.patch, label: `${p.patch}  ·  ${shortDay(p.firstSeen.slice(0, 10))}  ·  ${p.games} games` }))];
  if (state.patch && !patches.some((p) => p.patch === state.patch)) items.push({ value: state.patch, label: state.patch });
  ($('patch') as HTMLSelectElement).innerHTML = items.map((o) => `<option value="${esc(o.value)}"${o.value === state.patch ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
}

function renderModes(b: Breakdown): void {
  $('modes-hint').textContent = `${shortDay(b.from)} to ${shortDay(b.to)}${b.patch ? `, build ${b.patch}` : ''}`;
  if (b.modes.length === 0) { $('modes').innerHTML = '<p class="dk-empty">No finished games in this range.</p>'; return; }
  $('modes').innerHTML = `<div class="dk-rows">${b.modes.map((m, i) => {
    const art = state.game?.modes[MODE_ART[m.mode] ?? ''];
    return `<div class="dk-row">${art ? img(art, 'dk-rowart', 480, i < 2) : ''}
      <div class="dk-rowmain"><span class="dk-rowcount"><span class="dk-rownum">${int(m.games)}</span><span class="dk-rownumlbl">games</span></span>
        <div class="dk-rowwho"><span class="dk-rowtitle">${esc(MODE_LABEL[m.mode] ?? m.mode)}</span>
        <span class="dk-rowsub">${int(m.accounts)} accounts${m.avgPlacement == null ? '' : ` · avg place ${place(m.avgPlacement)} of ${m.seats}`}</span></div></div></div>`;
  }).join('')}</div>`;
}

const LOW_SAMPLE = 10;
const MEDAL_ORDER = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant'];

function renderHeroes(b: Breakdown): void {
  const modes = [...new Set(b.heroes.map((h) => h.mode))];
  state.heroMode = tabs($('hero-mode'), modes.map((m) => ({ value: m, label: MODE_LABEL[m] ?? m })), state.heroMode) as GameMode;
  const bands = [...new Set(b.heroes.filter((h) => h.mode === state.heroMode).map((h) => h.band))]
    .sort((a, z) => (a === 'all' ? -1 : z === 'all' ? 1 : MEDAL_ORDER.indexOf(a) - MEDAL_ORDER.indexOf(z)));
  state.heroBand = bands.length > 1
    ? tabs($('hero-band'), bands.map((x) => ({ value: x, label: x === 'all' ? 'All medals' : x, art: x === 'all' ? undefined : medalArt(x) })), state.heroBand)
    : (($('hero-band').innerHTML = ''), 'all');
  const seats = b.modes.find((m) => m.mode === state.heroMode)?.seats ?? 8;
  const lobby = state.heroMode === 'ranked' || state.heroMode === 'unrated_lobby';
  const offers = new Map(b.heroOffers.map((o) => [o.heroId, o]));
  const rows = b.heroes.filter((h) => h.mode === state.heroMode && h.band === state.heroBand);
  const { key, dir } = state.heroSort;
  const val = (h: HeroRow): number | string => {
    if (key === 'offer') return offers.get(h.heroId)?.offerPickRate ?? -1;
    if (key === 'heroId') return heroName(h.heroId);
    const v = h[key];
    return typeof v === 'string' ? v : (v ?? (dir < 0 ? -Infinity : Infinity));
  };
  rows.sort((a, z) => {
    const x = val(a), y = val(z);
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * dir;
  });
  const total = rows.reduce((a, h) => a + h.games, 0);
  $('heroes-hint').textContent = rows.length === 0 ? '' :
    `${int(total)} hero picks. Pick share is the hero's share of picks here.` +
    (lobby ? ' Picked when offered: how often it was taken when it was one of the three offered (all lobby games).' : '') +
    ` Dim rows have fewer than ${LOW_SAMPLE} games.`;
  if (rows.length === 0) { $('heroes').innerHTML = '<p class="dk-empty">No hero data for this mode and range.</p>'; return; }
  const maxShare = Math.max(...rows.map((h) => h.pickRate ?? 0));
  const th = (k: typeof key, label: string) =>
    `<th${k === key ? ` aria-sort="${dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-sort="${String(k)}">${label}</button></th>`;
  $('heroes').innerHTML = `<table><thead><tr>${th('heroId', 'Hero')}${th('games', 'Games')}${th('pickRate', 'Pick share')}${lobby ? th('offer', 'Picked when offered') : ''}${th('avgPlacement', 'Avg place')}${th('topHalfRate', topHalfLabel(seats))}${th('firstRate', '1st')}</tr></thead><tbody>${rows.map((h) => {
    const o = offers.get(h.heroId);
    return `<tr class="${h.games < LOW_SAMPLE ? 'low' : ''}"><td>${heroCell(h.heroId)}</td><td class="dk-num">${int(h.games)}</td>
      <td><span class="bar">${pct(h.pickRate)}${miniBar(h.pickRate, maxShare)}</span></td>
      ${lobby ? `<td>${o ? `${pct(o.offerPickRate)} <span class="dk-sub">${o.picked}/${o.offered}</span>` : 'n/a'}</td>` : ''}
      <td>${place(h.avgPlacement)}</td><td>${pct(h.topHalfRate)}</td><td>${pct(h.firstRate)}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function renderTribes(b: Breakdown): void {
  const modes = [...new Set([...b.tribesInRun, ...b.tribesFinal].map((t) => t.mode))];
  state.tribeMode = tabs($('tribe-mode'), modes.map((m) => ({ value: m, label: MODE_LABEL[m] ?? m })), state.tribeMode) as GameMode;
  const inRun = b.tribesInRun.filter((t) => t.mode === state.tribeMode);
  const fin = new Map(b.tribesFinal.filter((t) => t.mode === state.tribeMode).map((t) => [t.tribe, t]));
  const names = [...new Set([...inRun.map((t) => t.tribe), ...fin.keys()])];
  if (names.length === 0) { $('tribes').innerHTML = '<p class="dk-empty">No tribe data for this mode and range.</p>'; return; }
  const run = new Map(inRun.map((t) => [t.tribe, t]));
  names.sort((a, z) => (fin.get(z)?.games ?? 0) - (fin.get(a)?.games ?? 0) || (run.get(z)?.games ?? 0) - (run.get(a)?.games ?? 0));
  const cells = (t: TribeRow | undefined, first: boolean) => {
    const s = first ? ' class="sep"' : '';
    return t
      ? `<td${s}><span class="dk-num">${int(t.games)}</span></td><td>${pct(t.rate)}</td><td>${place(t.avgPlacement)}</td><td>${pct(t.top4Rate)}</td><td>${pct(t.firstRate)}</td>`
      : `<td${s}>n/a</td><td></td><td></td><td></td><td></td>`;
  };
  const head = (first: boolean) => `<th${first ? ' class="sep"' : ''}>Games</th><th>Share</th><th>Avg place</th><th>Top 4</th><th>1st</th>`;
  $('tribes').innerHTML = `<table><thead><tr><th></th><th class="group sep" colspan="5">Final board top tribe</th><th class="group sep" colspan="5">In run</th></tr>
    <tr><th>Tribe</th>${head(true)}${head(true)}</tr></thead><tbody>${names.map((n) => `<tr><td>${tribeCell(n)}</td>${cells(fin.get(n), true)}${cells(run.get(n), true)}</tr>`).join('')}</tbody></table>`;
}

function renderMedals(b: Breakdown): void {
  if (b.medals.length === 0) { $('medals').innerHTML = '<p class="dk-empty">No ranked games with a known medal in this range.</p>'; return; }
  $('medals').innerHTML = `<div class="dk-rows">${b.medals.map((m) => {
    const art = medalArt(m.medal);
    return `<div class="dk-row"><div class="dk-rowmain"><span class="dk-rowlead">${art ? img(art, 'dk-crest', 52) : ''}</span>
      <div class="dk-rowwho"><span class="dk-rowtitle">${esc(m.medal)}</span><span class="dk-rowsub">avg place ${place(m.avgPlacement)} of 8</span></div></div>
      <div class="dk-rowright"><span class="dk-rownum">${int(m.games)}</span><span class="dk-rownumlbl">games</span></div></div>`;
  }).join('')}</div>`;
}

function render(): void {
  $('sample').hidden = !state.sample;
  $('tz').textContent = state.overview?.tz ?? TZ;
  if (state.game) $('setline').textContent = `Live: ${state.game.setName ?? state.game.setId} · ${state.game.activeTribes.map(tribeName).join(', ')}`;
  renderFilters(state.breakdown);
  renderNav();
  const part = $('sec-' + state.sec);
  const has = state.sec === 'overview' ? !!state.overview : !!(state.part as Record<string, unknown>)[endpointOf(state.sec)];
  if (state.animate && has) {
    state.animate = false;
    part.classList.add('dk-anim');
    window.setTimeout(() => part.classList.remove('dk-anim'), 900); // a live re-read later never replays it
  }
  if (state.sec === 'overview') {
    if (state.overview) { renderTiles(state.overview); renderSeries(state.overview); }
    if (state.breakdown) {
      renderModes(state.breakdown);
      renderHeroes(state.breakdown);
      renderTribes(state.breakdown);
      renderMedals(state.breakdown);
    }
    renderHighlightsStrip();
  } else renderPart();
  tickUpdated();
}

// ── The nav (Overview | Live | Players | Fun stats | Balance | Health | Moderation) ──────────────────────────
function renderNav(): void {
  for (const b of $('views').querySelectorAll<HTMLButtonElement>('button')) {
    const on = view === 'moderation' ? b.dataset.view === 'moderation' : b.dataset.sec === state.sec;
    b.setAttribute('aria-pressed', String(on));
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  for (const s of SECTIONS) $(`sec-${s}`).hidden = s !== state.sec;
  $('page-title').textContent = SECTION_LABEL[state.sec];
  $('build-field').hidden = state.sec !== 'overview'; // a build stamp only exists on the overview's rows
  const lc = $('live-count');
  const n = state.part.live?.counts.online;
  lc.textContent = n == null ? '' : String(n);
  lc.hidden = n == null || n === 0;
}

function renderPart(): void {
  const el = $(`sec-${state.sec}`);
  const c = playersCtx(el);
  const p = state.part;
  if (state.sec === 'live' && p.live) el.innerHTML = renderLive(p.live, p.social ?? null, c);
  else if (state.sec === 'fun' && p.fun) el.innerHTML = renderFun(p.fun, c);
  else if (state.sec === 'players') el.innerHTML = playersTabs() + playersBody(c);
  else if (state.sec === 'health' && p.health) el.innerHTML = renderHealth(p.health, c);
  else if (state.sec === 'cosmetics' && p.cosmetics) el.innerHTML = renderCosmetics(p.cosmetics, c, { category: state.cosCat, looks: state.looks });
  else if (state.sec === 'balance' && p.balance) el.innerHTML = renderBalance(p.balance, c, state.bal, { set: state.balSet ?? '', liveSet: state.game?.setId ?? '', tiers: p.tiers ?? null, ancients: p.ancients ?? null, ancSort: state.ancSort, openHero: state.openHero });
}
function playersTabs(): string {
  return `<div class="dk-tabs dk-parttabs" role="group" aria-label="Players views">${PLAYER_TABS.map((t) =>
    `<button type="button" class="dk-tab" data-ptab="${t}" aria-pressed="${t === state.ptab}">${esc(PLAYER_TAB_LABEL[t])}</button>`).join('')}</div>`;
}
function playersBody(c: PlayersCtx): string {
  const p = state.part;
  if (state.ptab === 'roster') return p.roster ? renderRoster(p.roster, state.roster, c) : '';
  if (state.ptab === 'retention') return p.players ? renderPlayers(p.players, c) : '';
  return p.progression ? renderProgression(p.progression, c) : '';
}

function setSection(sec: Section): void {
  if (sec === state.sec && view === 'analytics') return;
  state.sec = sec;
  state.animate = true;
  if (view !== 'analytics') setView('analytics', false);
  history.replaceState(null, '', hashNow());
  document.title = `ASCENT ${SECTION_LABEL[sec]}`;
  render(); // show the part (and what it last held) at once, then read it fresh
  void refresh();
}
function setPlayerTab(t: PlayerTab): void {
  if (t === state.ptab) return;
  state.ptab = t;
  state.animate = true;
  history.replaceState(null, '', hashNow());
  render();
  void refresh();
}

// ── The player panel ───────────────────────────────────────────────────────────────────────────────────────
let lastFocus: HTMLElement | null = null;
async function loadPlayer(): Promise<void> {
  const id = state.player.id;
  if (!id) return;
  const seq = ++state.player.seq;
  showPanel();
  try {
    const [d] = await Promise.all([getJson<PlayerData>(`/api/player?${rangeQuery()}&user=${encodeURIComponent(id)}`), loadNames()]);
    if (seq !== state.player.seq) return;
    state.player.data = d;
  } catch (e) {
    if (seq !== state.player.seq) return;
    state.player.data = null;
    $('pd-body').innerHTML = `<div class="dk-banner">${esc(e instanceof Error ? e.message : 'The player could not be read.')}</div><button type="button" class="dk-btn v-ghost" id="pd-close">Close</button>`;
    return;
  }
  showPanel();
}
function showPanel(): void {
  const d = state.player.data;
  const body = $('pd-body');
  const wasHidden = $('pd').hidden;
  $('pd').hidden = false;
  $('pd-backdrop').hidden = false;
  document.body.classList.add('pd-open');
  if (!d || ('id' in d && d.id !== state.player.id)) {
    body.innerHTML = '<div class="pd-loading" aria-busy="true"><span class="dk-sub">Loading the player...</span></div><button type="button" class="pd-close" id="pd-close" aria-label="Close the player panel">✕</button>';
  } else if (!d.found) {
    body.innerHTML = '<p class="dk-empty">No such player (or a test account).</p><button type="button" class="dk-btn v-ghost" id="pd-close">Close</button>';
  } else {
    body.innerHTML = renderPlayer(d, playersCtx(body));
  }
  if (wasHidden) { lastFocus = document.activeElement as HTMLElement | null; $('pd-close')?.focus(); }
}
function openPlayer(id: string): void {
  if (!UUID.test(id)) return;
  if (state.player.id !== id) state.player.data = null;
  state.player.id = id;
  history.replaceState(null, '', hashNow());
  void loadPlayer();
}
function closePlayer(): void {
  state.player.id = null;
  state.player.data = null;
  state.player.seq++;
  $('pd').hidden = true;
  $('pd-backdrop').hidden = true;
  document.body.classList.remove('pd-open');
  history.replaceState(null, '', hashNow());
  lastFocus?.focus?.();
}

// ── Share cards ─────────────────────────────────────────────────────────────────────────────────────────────
let toastTimer = 0;
function toast(text: string): void {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2200);
}
async function shareAct(btn: HTMLButtonElement): Promise<void> {
  const id = btn.closest<HTMLElement>('[data-share]')?.dataset.share;
  const ins = id ? insights.get(id) : undefined;
  if (!ins) return;
  btn.disabled = true;
  try {
    if (btn.dataset.act === 'copy') toast((await copyText(ins.text)) ? 'Copied the line' : 'Copy was blocked by the browser');
    else toast((await saveCard(ins, artUrl, { backdrop: state.game?.chrome.backdrop, mark: state.game?.chrome.logo })) ? `Saved ${ins.file}.png` : 'The image could not be made');
  } finally {
    btn.disabled = false;
  }
}

// ── Wiring ───────────────────────────────────────────────────────────────────────────────────────────────
const tabValue = (ev: Event): string | undefined => (ev.target as HTMLElement).closest('button')?.dataset.v;

/** The range (and build) live in the URL hash, so a link opens the same view. */
function setRange(range: Range): void {
  state.range = range;
  history.replaceState(null, '', hashNow());
  renderFilters(state.breakdown);
  void refresh();
}

let searchRaf = 0;
function wire(): void {
  $('range-presets').addEventListener('click', (ev) => {
    const p = (ev.target as HTMLElement).closest('button')?.dataset.preset as Preset | undefined;
    if (p) setRange(presetRange(p, today()));
  });
  const dateChange = () => {
    const f = ($('from') as HTMLInputElement).value;
    const t = ($('to') as HTMLInputElement).value;
    if (f && t) setRange(customRange(f, t, today()));
  };
  $('from').addEventListener('change', dateChange);
  $('to').addEventListener('change', dateChange);
  $('patch').addEventListener('change', () => { state.patch = ($('patch') as HTMLSelectElement).value; setRange(state.range); });
  $('refresh').addEventListener('click', () => { state.funKey = ''; void refresh(); });
  window.addEventListener('hashchange', () => {
    const next = parseHash(location.hash, today());
    state.patch = next.build;
    state.range = next.range;
    state.sec = sectionOfHash(location.hash);
    state.ptab = playerTabOfHash(location.hash);
    const pid = playerOfHash(location.hash);
    if (pid !== state.player.id) { if (pid) openPlayer(pid); else if (state.player.id) closePlayer(); }
    void refresh();
  });
  // Live: no polling while the tab is hidden; one read on return, then the timer resumes.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(liveTimer); return; }
    if (polls()) void refresh(true);
    tickUpdated();
  });
  window.setInterval(() => { if (!document.hidden) tickUpdated(); }, 1000);
  $('hero-mode').addEventListener('click', (ev) => { const v = tabValue(ev); if (!v || !state.breakdown) return; state.heroMode = v as GameMode; state.heroBand = 'all'; renderHeroes(state.breakdown); });
  $('hero-band').addEventListener('click', (ev) => { const v = tabValue(ev); if (!v || !state.breakdown) return; state.heroBand = v; renderHeroes(state.breakdown); });
  $('heroes').addEventListener('click', (ev) => {
    const k = (ev.target as HTMLElement).closest('button')?.dataset.sort as typeof state.heroSort.key | undefined;
    if (!k || !state.breakdown) return;
    state.heroSort = { key: k, dir: state.heroSort.key === k ? -state.heroSort.dir : k === 'heroId' || k === 'avgPlacement' ? 1 : -1 };
    renderHeroes(state.breakdown);
  });
  $('tribe-mode').addEventListener('click', (ev) => { const v = tabValue(ev); if (!v || !state.breakdown) return; state.tribeMode = v as GameMode; renderTribes(state.breakdown); });
  let raf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (state.sec !== 'overview') renderPart();
      else if (state.overview) { renderTiles(state.overview); renderSeries(state.overview); }
    });
  });
  wireTips();
  // The Cosmetics part's category filter is local (the read already carries every item).
  $('sec-cosmetics').addEventListener('click', (ev) => {
    const look = (ev.target as HTMLElement).closest<HTMLElement>('button[data-lsort]')?.dataset.lsort as LookKey | undefined;
    if (look) { state.looks = nextLookSort(state.looks, look); renderPart(); $('sec-cosmetics').querySelector<HTMLButtonElement>(`button[data-lsort="${look}"]`)?.focus(); return; }
    const v = (ev.target as HTMLElement).closest('#cos-cat button')?.getAttribute('data-v');
    if (!v || v === state.cosCat) return;
    state.cosCat = v;
    renderPart();
    $('sec-cosmetics').querySelector<HTMLButtonElement>(`#cos-cat button[data-v="${CSS.escape(v)}"]`)?.focus();
  });
  // The balance view: mode + set are server filters (a fresh read); view, tribe, tier, sample and sort are local.
  $('sec-balance').addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const mode = t.closest('#bal-mode button')?.getAttribute('data-v');
    if (mode && mode !== state.balMode) { state.balMode = mode; void refresh(); return; }
    const v = t.closest('#bal-view button')?.getAttribute('data-v') as BalView | null;
    if (v && v !== state.bal.view) { state.bal = { ...state.bal, view: v, q: '', ...(state.balSorts[v] ?? defaultSort(v)) }; renderPart(); return; }
    // Ancient picks by hero: what the cells show, the grid's sort, and a Heroes-tab row opening its hero's picks.
    const metric = t.closest('button[data-ametric]')?.getAttribute('data-ametric') as AncMetric | null;
    if (metric) { state.ancSort = { ...state.ancSort, metric }; renderPart(); $('sec-balance').querySelector<HTMLButtonElement>(`button[data-ametric="${metric}"]`)?.focus(); return; }
    const asort = t.closest('button[data-asort]')?.getAttribute('data-asort');
    if (asort) { state.ancSort = nextAncSort(state.ancSort, asort); renderPart(); $('sec-balance').querySelector<HTMLButtonElement>(`button[data-asort="${CSS.escape(asort)}"]`)?.focus(); return; }
    const hero = t.closest('tr[data-hhero]')?.getAttribute('data-hhero');
    if (hero && !t.closest('button, a')) { state.openHero = state.openHero === hero ? null : hero; renderPart(); return; }
    const sort = t.closest('button[data-bsort]')?.getAttribute('data-bsort');
    if (sort) {
      const next = nextSort(state.bal, sort);
      state.balSorts[state.bal.view] = next;
      state.bal = { ...state.bal, ...next };
      renderPart();
      // keep the keyboard on the header that was pressed (the table is re-rendered)
      $('sec-balance').querySelector<HTMLButtonElement>(`button[data-bsort="${sort}"]`)?.focus();
    }
  });
  // A Heroes-tab row is a keyboard target too (Enter or Space opens it).
  $('sec-balance').addEventListener('keydown', (ev) => {
    const row = (ev.target as HTMLElement).closest('tr[data-hhero]');
    if (!row || (ev.key !== 'Enter' && ev.key !== ' ')) return;
    ev.preventDefault();
    const hero = row.getAttribute('data-hhero');
    state.openHero = state.openHero === hero ? null : hero;
    renderPart();
    $('sec-balance').querySelector<HTMLElement>(`tr[data-hhero="${CSS.escape(hero ?? '')}"]`)?.focus();
  });
  $('sec-balance').addEventListener('change', (ev) => {
    const t = ev.target as HTMLSelectElement;
    if (t.id === 'bal-set') { state.balSet = t.value; void refresh(); }
    else if (t.id === 'bal-tribe') { state.bal = { ...state.bal, tribe: t.value }; renderPart(); }
    else if (t.id === 'bal-tier') { state.bal = { ...state.bal, tier: Number(t.value) || 0 }; renderPart(); }
    else if (t.id === 'bal-min') { state.bal = { ...state.bal, min: Number(t.value) || 0 }; renderPart(); }
  });
  // The card / rune search: only the rows re-render while typing, so the field keeps its focus.
  let balSearchRaf = 0;
  $('sec-balance').addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.id !== 'bal-q') return;
    state.bal = { ...state.bal, q: t.value };
    cancelAnimationFrame(balSearchRaf);
    balSearchRaf = requestAnimationFrame(() => {
      const d = state.part.balance;
      const body = document.getElementById('bal-body');
      if (!d || !body) return;
      const c = playersCtx($('sec-balance'));
      const items = balanceItems(d, c, state.bal, state.balSet ?? '');
      body.innerHTML = itemBody(state.bal.view, items, state.bal, c, c.names?.cards);
      $('bal-shown').textContent = int(items.length);
      $('bal-enough').textContent = int(items.filter((i) => evidenceOf(i) !== 'insufficient').length);
    });
  });
  // The Players part: its tabs, the table's sort, mode and search.
  $('sec-players').addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const tab = t.closest<HTMLElement>('button[data-ptab]')?.dataset.ptab as PlayerTab | undefined;
    if (tab) { setPlayerTab(tab); return; }
    const sort = t.closest<HTMLElement>('button[data-rsort]')?.dataset.rsort as RosterKey | undefined;
    if (sort) { state.roster = { ...state.roster, key: sort, dir: state.roster.key === sort ? (-state.roster.dir as 1 | -1) : firstDir(sort) }; renderPart(); return; }
    const mode = t.closest<HTMLElement>('button[data-rmode]')?.dataset.rmode as ModeFilter | undefined;
    if (mode) { state.roster = { ...state.roster, mode }; renderPart(); }
  });
  $('sec-players').addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.id !== 'pl-q') return;
    state.roster = { ...state.roster, q: t.value };
    cancelAnimationFrame(searchRaf);
    searchRaf = requestAnimationFrame(() => {
      const d = state.part.roster;
      if (!d) return;
      const b = rosterBody(d, state.roster, playersCtx($('sec-players')));
      $('pl-body').innerHTML = b.html;
      $('pl-shown').textContent = int(b.shown);
    });
  });
  // Any player name anywhere opens the panel; any share card's buttons save or copy it.
  document.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const share = t.closest<HTMLButtonElement>('[data-share] button[data-act]');
    if (share) { void shareAct(share); return; }
    if (t.closest('#pd-close') || t.id === 'pd-backdrop') { closePlayer(); return; }
    const who = t.closest<HTMLElement>('[data-player]');
    if (who?.dataset.player) openPlayer(who.dataset.player);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && state.player.id) closePlayer();
  });
}

// ── The views (Analytics parts | Moderation), in the nav; the view rides the URL hash with the range ───────────
let view: View = viewOfHash(location.hash);
const hashNow = (): string => {
  let h = withSection(withView(toHash(state.range, state.patch), view), state.sec, state.ptab);
  if (state.player.id) h += `${h.length > 1 ? '&' : '#'}player=${state.player.id}`;
  return h;
};
function setView(v: View, push = true): void {
  view = v;
  $('view-analytics').hidden = v !== 'analytics';
  $('view-moderation').hidden = v !== 'moderation';
  document.body.dataset.view = v; // the range chips (Live, time zone, Updated) belong to Analytics only
  renderNav();
  document.title = v === 'moderation' ? 'ASCENT Moderation' : `ASCENT ${SECTION_LABEL[state.sec]}`;
  if (push) history.replaceState(null, '', hashNow());
  if (v === 'moderation') { if (push) showModeration(); }
  else if (state.overview && state.sec === 'overview') { renderTiles(state.overview); renderSeries(state.overview); } // sized now that it shows
}
$('views').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  if (b.dataset.view === 'moderation') setView('moderation');
  else if (b.dataset.sec && (SECTIONS as readonly string[]).includes(b.dataset.sec)) setSection(b.dataset.sec as Section);
});
window.addEventListener('hashchange', () => { const v = viewOfHash(location.hash); if (v !== view) setView(v, false); });

wire();
wireModeration((n) => {
  const el = $('mod-count');
  el.textContent = n > 99 ? '99+' : String(n);
  el.hidden = n === 0;
  $('views').querySelector('[data-view="moderation"]')?.setAttribute('aria-label', n ? `Moderation, ${n} open` : 'Moderation');
});
setView(view, false);
history.replaceState(null, '', hashNow());
renderFilters(null);
void loadGame().then(() => refresh());
