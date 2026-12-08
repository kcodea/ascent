// The Players view (owner 2026-11-28: "show playtime by players etc and average game length by players"): the roster
// table (sortable, searchable, per mode) and the one-player panel. Pure helpers at the top are unit tested; the
// renderers return HTML strings in the page's kit, every player-written value escaped.
import { placementChart, stackedBars } from './charts';
import { MODE_LABEL, bucketLabel, esc, int, place } from './format';
import { cardHtml, type ArtUrl } from './shareCard';
import { dayOf, duration, handleOf, playerInsights, type Insight, type MinionName } from './fun';
import type { Ctx } from './sections';
import type { GameMode, ModeCell, PlayerDetail, RosterData, RosterRow } from './types';

// ── The mode filter ─────────────────────────────────────────────────────────────────────────────────────────
export const MODE_FILTERS = ['all', 'ranked', 'unrated_lobby', 'practice', 'versus', 'ranked_duos', 'tutorial'] as const;
export type ModeFilter = (typeof MODE_FILTERS)[number];
export const MODE_FILTER_LABEL: Record<ModeFilter, string> = {
  all: 'All modes', ranked: 'Ranked', unrated_lobby: 'Unrated', practice: 'Practice', versus: 'Versus', ranked_duos: 'Ranked Duos', tutorial: 'Tutorial',
};
const MODES_OF: Record<ModeFilter, GameMode[] | null> = {
  all: null, ranked: ['ranked'], unrated_lobby: ['unrated_lobby'], practice: ['practice'],
  versus: ['versus_duel', 'versus_group', 'versus_duos'], ranked_duos: ['ranked_duos'], tutorial: ['tutorial'],
};
/** Modes that never carry a play clock (said on the page, and their time columns read "no clock"). */
export const NO_CLOCK: ReadonlySet<ModeFilter> = new Set(['versus', 'ranked_duos', 'tutorial']);

/** One table row: a roster row seen through a mode filter. */
export interface RosterView {
  id: string; name: string | null; tag: string | null; handle: string;
  games: number; timed: number; ms: number; avgMs: number | null; best: number | null; avgPlace: number | null;
  firstAt: string | null; lastAt: string | null; online: boolean; division: number | null; level: number | null;
}

/** A row through the filter, or null when the player has no game in those modes. */
export function viewOf(r: RosterRow, f: ModeFilter): RosterView | null {
  const keys = MODES_OF[f];
  let games = r.games, timed = r.timed, ms = r.ms, best = r.best, avgPlace = r.avgPlace;
  if (keys) {
    const cells = keys.map((k) => r.modes[k]).filter((c): c is ModeCell => !!c);
    games = cells.reduce((a, c) => a + c[0], 0);
    if (games === 0) return null;
    timed = cells.reduce((a, c) => a + c[1], 0);
    ms = cells.reduce((a, c) => a + Number(c[2]), 0);
    const bests = cells.map((c) => c[3]).filter((x): x is number => x != null);
    best = bests.length ? Math.min(...bests) : null;
    const pn = cells.reduce((a, c) => a + c[5], 0);
    avgPlace = pn > 0 ? Math.round((cells.reduce((a, c) => a + c[4], 0) / pn) * 100) / 100 : null;
  }
  const lastAt = [r.lastSeenAt, r.lastGameAt].filter((x): x is string => !!x).sort().pop() ?? null;
  return {
    id: r.id, name: r.name, tag: r.tag, handle: handleOf(r), games, timed, ms: Number(ms), avgMs: timed > 0 ? Number(ms) / timed : null,
    best, avgPlace: avgPlace == null ? null : Number(avgPlace), firstAt: r.firstAt, lastAt, online: r.online, division: r.division, level: r.level,
  };
}

export type RosterKey = 'handle' | 'games' | 'ms' | 'avgMs' | 'best' | 'avgPlace' | 'division' | 'firstAt' | 'lastAt';
export interface RosterState { q: string; mode: ModeFilter; key: RosterKey; dir: 1 | -1 }
export const DEFAULT_ROSTER: RosterState = { q: '', mode: 'all', key: 'games', dir: -1 };

/** Search (name, Name#1234, Name #1234 or part of an id), the mode filter, then the sort. Missing values sort last. */
export function rosterRows(d: RosterData, st: RosterState): RosterView[] {
  const q = st.q.trim().toLowerCase().replace(/\s*#\s*/, '#');
  const rows = d.players.map((r) => viewOf(r, st.mode)).filter((r): r is RosterView => !!r)
    .filter((r) => !q || `${r.name ?? ''}#${r.tag ?? ''}`.toLowerCase().includes(q) || r.id.startsWith(q));
  const val = (r: RosterView): string | number | null => (st.key === 'handle' ? r.handle.toLowerCase() : r[st.key]);
  return rows.sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null && y == null) return a.handle.localeCompare(b.handle);
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number);
    return c * st.dir || a.handle.localeCompare(b.handle);
  });
}
/** A column's first click: names, places and the first game ascend; counts and times descend. */
export const firstDir = (k: RosterKey): 1 | -1 => (k === 'handle' || k === 'best' || k === 'avgPlace' || k === 'firstAt' ? 1 : -1);

/** "5 m ago", "3 h ago", "2 d ago", or the day. */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'n/a';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (!Number.isFinite(s)) return 'n/a';
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} m ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 14) return `${Math.round(s / 86400)} d ago`;
  return dayOf(iso);
}

// ── Renderers ─────────────────────────────────────────────────────────────────────────────────────────────
export interface PlayersCtx extends Ctx {
  divName(d: number | null): string;
  medalArt(d: number | null): string | null;
  artUrl: ArtUrl;
  minionName: MinionName;
  rangeLabel: string;
  /** Insights rendered on the page, kept by id for Save image / Copy. */
  keep(ins: Insight[]): void;
}

const avatar = (handle: string): string => `<span class="pl-av" aria-hidden="true">${esc((handle.trim()[0] ?? '?').toUpperCase())}</span>`;
export const playerChip = (r: { id: string; name: string | null; tag: string | null }, extra = ''): string =>
  `<button type="button" class="pl-who" data-player="${esc(r.id)}" aria-label="Open ${esc(handleOf(r))}">${avatar(handleOf(r))}<span class="pl-name">${esc(r.name ?? handleOf(r))}${r.tag ? `<span class="pl-tag">#${esc(r.tag)}</span>` : ''}</span>${extra}</button>`;

/** The table's rows (re-rendered alone while typing in the search, so the field keeps its focus). */
export function rosterBody(d: RosterData, st: RosterState, c: PlayersCtx): { html: string; shown: number } {
  const rows = rosterRows(d, st);
  const noClock = NO_CLOCK.has(st.mode);
  const html = rows.length === 0 ? `<tr><td colspan="8" class="pl-none">${st.q ? 'No player matches that search.' : 'No games in this mode and range.'}</td></tr>`
    : rows.map((r) => {
      const art = c.medalArt(r.division);
      return `<tr data-player="${esc(r.id)}">
        <td>${playerChip(r, r.online ? '<span class="pl-on" aria-label="Online now"></span>' : '')}</td>
        <td class="dk-num">${int(r.games)}</td>
        <td>${noClock ? '<span class="dk-sub">no clock</span>' : r.timed ? duration(r.ms) : '<span class="dk-sub">n/a</span>'}</td>
        <td>${noClock ? '' : r.avgMs != null ? duration(r.avgMs) : '<span class="dk-sub">n/a</span>'}</td>
        <td>${r.best == null ? '<span class="dk-sub">n/a</span>' : `${r.best}<span class="dk-sub"> · avg ${place(r.avgPlace)}</span>`}</td>
        <td>${r.division == null ? '<span class="dk-sub">Unranked</span>' : `<span class="pl-rank">${art ? `<img src="${esc(art)}" alt="" width="24" height="24" loading="lazy" />` : ''}${esc(c.divName(r.division))}</span>`}</td>
        <td>${esc(dayOf(r.firstAt)) || '<span class="dk-sub">n/a</span>'}</td>
        <td>${r.online ? '<span class="pl-online">Online</span>' : esc(ago(r.lastAt))}</td>
      </tr>`;
    }).join('');
  return { html, shown: rows.length };
}

export function renderRoster(d: RosterData, st: RosterState, c: PlayersCtx): string {
  const th = (k: RosterKey, label: string, cls = '') =>
    `<th class="${cls}"${k === st.key ? ` aria-sort="${st.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-rsort="${k}">${label}</button></th>`;
  const t = d.totals;
  const head = `<div class="dk-stats dk-stats-4">
      <article class="dk-stat"><span class="dk-statlbl">Players</span><span class="dk-statval">${int(t.players)}</span><span class="dk-statsub">Finished a game in this range</span></article>
      <article class="dk-stat"><span class="dk-statlbl">Games</span><span class="dk-statval">${int(t.games)}</span><span class="dk-statsub">${int(t.timedGames)} with a play clock</span></article>
      <article class="dk-stat"><span class="dk-statlbl">Time played</span><span class="dk-statval">${duration(t.activeMs)}</span><span class="dk-statsub">Lobby and Practice only</span></article>
      <article class="dk-stat"><span class="dk-statlbl">Average game</span><span class="dk-statval">${t.timedGames ? duration(t.activeMs / t.timedGames) : 'n/a'}</span><span class="dk-statsub">Over games with a clock</span></article>
    </div>`;
  const body = rosterBody(d, st, c);
  const modeTabs = MODE_FILTERS.map((m) => `<button type="button" class="dk-tab" data-rmode="${m}" aria-pressed="${m === st.mode}">${esc(MODE_FILTER_LABEL[m])}</button>`).join('');
  return `${head}
    <section class="dk-section dk-in">
      <div class="dk-sechead"><h2>Players</h2><span class="dk-secaside"><span id="pl-shown">${int(body.shown)}</span> shown · click a player for their page</span></div>
      <div class="dk-secbody">
        <div class="pl-tools">
          <label class="dk-field pl-search"><span class="dk-label">Search</span><input class="dk-well" type="search" id="pl-q" value="${esc(st.q)}" maxlength="40" placeholder="Name or Name #1234" autocomplete="off" /></label>
          <div class="dk-tabs" role="group" aria-label="Mode">${modeTabs}</div>
        </div>
        <div class="dk-tablewrap"><table class="pl-table"><thead><tr>${th('handle', 'Player')}${th('games', 'Games')}${th('ms', 'Play time')}${th('avgMs', 'Avg game')}${th('best', 'Best place')}${th('division', 'Rank')}${th('firstAt', 'First game')}${th('lastAt', 'Last seen')}</tr></thead>
          <tbody id="pl-body">${body.html}</tbody></table></div>
        <p class="dk-hint">${esc(TIME_NOTE)}</p>
      </div>
    </section>`;
}

/** How play time and game length are measured (shown on the page). */
export const TIME_NOTE = 'Play time is the game\'s own active clock: time a game was on screen with the window focused, no single step over a minute. Lobby and Practice games record it. Versus, Ranked Duos and the tutorial record no clock, so they count as games but never as time. A clock over 4 hours is left out as an error. Average game = play time ÷ games with a clock.';

export function renderPlayer(p: PlayerDetail, c: PlayersCtx): string {
  const who = handleOf(p);
  const art = c.medalArt(p.division);
  const pres = p.presence;
  const online = pres && pres.status !== 'offline';
  const t = p.totals;
  const status = online
    ? `<span class="dk-chip dk-live"><i aria-hidden="true"></i>${pres!.status === 'in_game' ? 'In a game' : 'Online'}</span>`
    : `<span class="dk-chip">Last seen ${esc(ago(pres?.seen ?? t.lastAt))}</span>`;
  const ins = playerInsights(p, c.minionName, c.rangeLabel);
  c.keep(ins);
  const series = p.series.length > 1 ? `<div class="dk-chart">${stackedBars(p.series.map((x) => bucketLabel(x.t, p.bucket)), p.series.map((x) => [Math.round(x.ms / 60000)]), [1], Math.max(280, c.chartWidth), 150, 'Minutes played')}</div>` : '';
  // PLACEMENTS + MMR over the selected range (owner 2026-11-29).
  const games = p.games ?? [];
  const placeChart = games.length > 1
    ? `<div class="dk-chart pd-places" id="pd-places">${placementChart(games.map((g) => g.placement), Math.max(280, c.chartWidth))}</div>
      <p class="dk-hint"><span class="pc-key top"></span>Top 4 <span class="pc-key low"></span>5th to 8th <span class="pc-key avg"></span>average ${place(t.avgPlace)}. ${int(games.length)} games, oldest on the left${games.length >= 400 ? ' (the 400 most recent)' : ''}.</p>`
    : games.length === 1 ? `<p class="dk-hint">One game in this range: ${ORD(games[0]!.placement)} place.</p>` : '<p class="dk-empty">No lobby or Practice games in this range.</p>';
  const mmr = p.mmr;
  const mmrVal = !mmr || mmr.games === 0 ? 'n/a' : `${mmr.net > 0 ? '+' : ''}${int(mmr.net)}`;
  const mmrCls = !mmr || mmr.games === 0 || mmr.net === 0 ? '' : mmr.net > 0 ? ' pos' : ' neg';
  const recordRow = (label: string, value: string, sub: string) => `<div class="pd-rec"><span class="dk-statlbl">${esc(label)}</span><span class="pd-recval">${value}</span><span class="dk-sub">${sub}</span></div>`;
  const r = p.records;
  const records = [
    r.longest ? recordRow('Longest game', esc(duration(r.longest.ms)), `${esc(dayOf(r.longest.at))} · ${esc(MODE_LABEL[r.longest.mode as GameMode] ?? r.longest.mode)}`) : '',
    r.rounds ? recordRow('Most rounds', `Round ${int(r.rounds.wave)}`, esc(dayOf(r.rounds.at))) : '',
    r.mvp ? recordRow('Top MVP damage', int(r.mvp.damage), `${esc(r.mvp.name)} · ${esc(dayOf(r.mvp.at))}`) : '',
    r.peak ? recordRow('Peak minion', `${int(r.peak.attack)} / ${int(r.peak.health)}`, `${esc(c.minionName(r.peak.cardId))}${r.peak.wave ? ` · round ${r.peak.wave}` : ''}`) : '',
  ].filter(Boolean).join('');
  return `
    <header class="pd-head">
      ${avatar(who)}
      <div class="pd-who">
        <h2 id="pd-title">${esc(p.name ?? who)}${p.tag ? `<span class="pl-tag">#${esc(p.tag)}</span>` : ''}</h2>
        <div class="pd-meta">${status}${p.division != null ? `<span class="dk-chip">${art ? `<img src="${esc(art)}" alt="" width="20" height="20" />` : ''}${esc(c.divName(p.division))}</span>` : ''}${p.level ? `<span class="dk-chip">Level ${int(p.level)}</span>` : ''}${p.firstAt ? `<span class="dk-chip">Since ${esc(dayOf(p.firstAt))}</span>` : ''}</div>
        ${online && pres?.game ? `<p class="pd-now">${esc(gameLine(pres.game) ?? '')}</p>` : ''}
      </div>
      <button type="button" class="pd-close" id="pd-close" aria-label="Close the player panel">✕</button>
    </header>
    <div class="pd-tiles">
      <div><span class="dk-statval">${int(t.games)}</span><span class="dk-statlbl">games</span></div>
      <div><span class="dk-statval">${duration(t.ms)}</span><span class="dk-statlbl">played</span></div>
      <div><span class="dk-statval">${t.timed ? duration(t.ms / t.timed) : 'n/a'}</span><span class="dk-statlbl">avg game</span></div>
      <div><span class="dk-statval">${t.best ?? 'n/a'}</span><span class="dk-statlbl">best place</span></div>
      <div><span class="dk-statval">${place(t.avgPlace)}</span><span class="dk-statlbl">avg place</span></div>
      <div><span class="dk-statval${mmrCls}">${mmrVal}</span><span class="dk-statlbl">net MMR${mmr && mmr.games ? ` · ${int(mmr.games)} ranked` : ''}</span></div>
      ${p.packs ? `<div><span class="dk-statval">${int(p.packs.opened)}</span><span class="dk-statlbl">packs ripped</span></div>
      <div><span class="dk-statval">${p.packs.bought ? int(Math.round(p.packs.spent / p.packs.bought)) : 'n/a'}</span><span class="dk-statlbl">avg Aether per pack${p.packs.bought ? ` · ${int(p.packs.bought)} bought, ${int(p.packs.spent)} total` : ''}</span></div>` : ''}
    </div>
    <p class="dk-hint">${int(t.firsts)} wins and ${int(t.top4)} Top 4 finishes · average place ${place(t.avgPlace)} (lobby and Practice). ${esc(c.rangeLabel)}.</p>
    <h3 class="dk-h3">Placements <span class="dk-sub">every lobby and Practice game, ${esc(c.rangeLabel)}</span></h3>
    ${placeChart}
    ${series ? `<h3 class="dk-h3">Minutes played per ${esc(p.bucket)}</h3>${series}` : ''}
    ${ins.length ? `<h3 class="dk-h3">Their cards</h3><div class="fx-grid fx-grid-sm">${ins.map((x) => cardHtml(x, c.artUrl, 'sm')).join('')}</div>` : '<p class="dk-empty">No fun stats in this range yet.</p>'}
    ${records ? `<h3 class="dk-h3">Records</h3><div class="pd-recs">${records}</div>` : ''}
    <div class="pd-split">
      <div><h3 class="dk-h3">Modes</h3>${p.modes.length ? `<ol class="dk-rank">${p.modes.map((m) => `<li><span class="dk-rankname">${esc(MODE_LABEL[m.mode] ?? m.mode)} <span class="dk-sub">${m.timed ? duration(m.ms) : 'no clock'}</span></span><span class="dk-num">${int(m.games)}</span></li>`).join('')}</ol>` : '<p class="dk-empty">None.</p>'}</div>
      <div><h3 class="dk-h3">Favourite heroes</h3>${p.heroes.length ? `<div class="pd-heroes">${p.heroes.map((h) => `<div class="pd-hero">${c.heroCell(h.heroId)}<span class="dk-sub">${int(h.games)} games${h.avgPlace != null ? ` · avg ${place(h.avgPlace)}` : ''}${h.firsts ? ` · ${h.firsts} wins` : ''}</span></div>`).join('')}</div>` : '<p class="dk-empty">None.</p>'}</div>
    </div>
    ${p.tribes.length ? `<h3 class="dk-h3">Favourite tribes <span class="dk-sub">final board, lobby</span></h3><div class="pd-tribes">${p.tribes.map((x) => `<div class="pd-tribe">${c.tribeCell(x.tribe)}<span class="dk-sub">${int(x.games)} · avg ${place(x.avgPlace)}</span></div>`).join('')}</div>` : ''}
    <h3 class="dk-h3">Recent games</h3>
    ${p.recent.length ? `<div class="dk-tablewrap"><table><thead><tr><th>When</th><th>Mode</th><th>Hero</th><th>Place</th><th>Length</th></tr></thead><tbody>${p.recent.map((g) =>
      `<tr><td>${esc(new Date(g.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td>${esc(MODE_LABEL[g.mode] ?? g.mode)}</td><td>${g.heroId ? esc(c.game?.heroes[g.heroId]?.name ?? g.heroId) : '<span class="dk-sub">n/a</span>'}</td><td>${g.placement == null ? '<span class="dk-sub">n/a</span>' : `${g.placement} <span class="dk-sub">of ${g.seats}</span>`}</td><td>${g.ms ? duration(g.ms) : '<span class="dk-sub">no clock</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="dk-empty">No games in this range.</p>'}`;
}

// ── A game in progress, in words (the client's FriendGameStatus; labels mirror packages/ui/src/friends/gameStatus.ts) ──
const PRESENCE_MODE: Record<string, string> = {
  ranked: 'Ranked', casual: 'Unrated', lobby: 'Lobby', practice: 'Practice', versus_1v1: 'Versus 1v1', versus: 'Versus',
  versus_group: 'Versus group', versus_duos: 'Versus Duos', ranked_duos: 'Ranked Duos', tutorial: 'Tutorial', gauntlet: 'Gauntlet',
};
export const presenceMode = (m: string | null | undefined): string | null => (m ? PRESENCE_MODE[m] ?? m.replace(/_/g, ' ') : null);
const ORD = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** "Round 7 · Shopping · 3rd of 5 left" for a game status; null for anything else. */
export function gameLine(g: { round?: number; phase?: string; step?: string; place?: { rank: number; left: number } | null; foe?: string | null; final?: number | null; vs?: string | null } | null | undefined): string | null {
  if (!g || typeof g.round !== 'number') return null;
  const step = g.step ?? (g.phase === 'combat' ? 'fight' : g.phase);
  const words: Record<string, string> = { hero: 'Hero Select', shop: 'Shopping', ending: 'Ending turn', fight: g.foe ? `Fighting ${g.foe}` : 'Fighting', out: 'Knocked out', won: 'Won the game', done: g.final ? `Finished ${ORD(g.final)}` : 'Finished' };
  const parts = [g.round > 0 ? `Round ${g.round}` : null, step ? words[step] ?? null : null,
    g.place && g.place.left > 0 ? `${ORD(g.place.rank)} of ${g.place.left} left` : g.vs ? g.vs : null];
  return parts.filter(Boolean).join(' · ') || null;
}
const ACT: Record<string, string> = {
  menu: 'Main menu', modes: 'Choosing a mode', learn: 'Tutorial', career: 'Browsing Career', leaderboard: 'Browsing the Leaderboard',
  hall: 'Browsing the Hall of Champions', recent: 'Browsing Recent Games', live: 'Browsing Live Games', collection: 'Collection',
  compendium: 'Compendium', patch_notes: 'Patch Notes', settings: 'Settings', friends: 'Friends', replay: 'Watching a replay',
  spectate: 'Watching a game', versus_browser: 'Looking for a Versus room', duos_browser: 'Looking for a Duo party',
  versus_room: 'In a Versus room', duo_party: 'In a Duo party', hero_select: 'Hero Select', practice_setup: 'Setting up Practice',
};
/** What an online player is doing out of a game ("Browsing Career"). */
export const activityLine = (act: string | null | undefined): string => (act ? ACT[act] ?? 'Online' : 'Online');
