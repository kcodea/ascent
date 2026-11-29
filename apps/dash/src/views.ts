// Round three's two new parts (owner 2026-11-28): LIVE (who is on right now, by name, and what they are doing) and FUN
// STATS (the shareable cards, the records and every counter lobby-wide), plus the Highlights strip the Overview opens
// with. HTML strings in the page's kit; every player-written value is escaped.
import { esc, int } from './format';
import { FUN_GROUP_LABEL, FUN_STATS, PEAK_TRACKING_FROM, dayOf, duration, handleOf, highlights, minionInsight, statInsight, trackedSince, type FunGroup, type Insight } from './fun';
import { activityLine, ago, gameLine, playerChip, presenceMode, type PlayersCtx } from './players';
import { renderSocial } from './sections';
import { cardHtml } from './shareCard';
import type { FunData, LiveData, LivePlayer, SocialData } from './types';

// ── Live ─────────────────────────────────────────────────────────────────────────────────────────────────────
function liveRow(p: LivePlayer, c: PlayersCtx): string {
  const g = p.game;
  const inGame = p.status === 'in_game';
  const mode = presenceMode(g?.mode ?? p.mode);
  const hero = inGame && g?.hero ? c.heroCell(g.hero) : '';
  const what = inGame ? gameLine(g) ?? 'In a game' : activityLine(g?.act);
  const hp = inGame && g?.health != null ? `<span class="lv-hp" aria-label="Health ${int(g.health)}${g.armor ? ` and ${int(g.armor)} Armor` : ''}">${int(g.health)}${g.armor ? `<span class="dk-sub"> +${int(g.armor)}</span>` : ''}</span>` : '';
  const tier = inGame && g?.tier ? `<span class="dk-chip">Tier ${int(g.tier)}</span>` : '';
  const div = p.division != null ? `<span class="lv-rank">${c.medalArt(p.division) ? `<img src="${esc(c.medalArt(p.division)!)}" alt="" width="22" height="22" />` : ''}${esc(c.divName(p.division))}</span>` : '';
  return `<div class="lv-row ${inGame ? 'is-game' : ''}">
    ${playerChip(p)}
    <div class="lv-what"><span class="lv-mode">${esc(inGame ? mode ?? 'In a game' : 'Online')}${p.watching ? ' · watching' : ''}</span><span class="lv-line">${esc(what)}</span></div>
    <div class="lv-hero">${hero}</div>
    <div class="lv-side">${hp}${tier}${div}<span class="dk-sub">${esc(ago(p.seen))}</span></div>
  </div>`;
}

export function renderLive(l: LiveData, social: SocialData | null, c: PlayersCtx): string {
  const inGame = l.players.filter((p) => p.status === 'in_game');
  const online = l.players.filter((p) => p.status !== 'in_game');
  const byMode = new Map<string, number>();
  for (const p of inGame) { const m = presenceMode(p.game?.mode ?? p.mode) ?? 'Other'; byMode.set(m, (byMode.get(m) ?? 0) + 1); }
  const chips = [...byMode.entries()].sort((a, b) => b[1] - a[1]).map(([m, n]) => `<span class="dk-chip">${esc(m)} ${n}</span>`).join('');
  const at = new Date(l.at);
  const list = (rows: LivePlayer[], empty: string) => (rows.length ? `<div class="lv-list">${rows.map((p) => liveRow(p, c)).join('')}</div>` : `<p class="dk-empty">${empty}</p>`);
  return `
    <div class="lv-now dk-in">
      <div class="lv-count is-game"><span class="lv-num">${int(l.counts.inGame)}</span><span class="dk-statlbl">in a game</span><div class="dk-chips">${chips}</div></div>
      <div class="lv-count"><span class="lv-num">${int(l.counts.online)}</span><span class="dk-statlbl">online</span><span class="dk-sub">seen by the friends hub in the last 5 minutes</span></div>
      <div class="lv-count"><span class="lv-num">${int(l.counts.watching)}</span><span class="dk-statlbl">watching</span><span class="dk-sub">spectating a live game</span></div>
      <span class="lv-at"><span class="dk-live"><i aria-hidden="true"></i>Live</span> as of ${esc(at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))} · updates every minute</span>
    </div>
    <section class="dk-section dk-in"><div class="dk-sechead"><h2>In a game</h2><span class="dk-secaside">${int(inGame.length)} players · mode, round, step and place from the game itself</span></div>
      <div class="dk-secbody">${list(inGame, 'Nobody is in a game right now.')}</div></section>
    <section class="dk-section dk-in"><div class="dk-sechead"><h2>Online</h2><span class="dk-secaside">${int(online.length)} players · what screen they are on</span></div>
      <div class="dk-secbody">${list(online, 'Nobody else is online.')}</div></section>
    ${l.watchers.length ? `<section class="dk-section dk-in"><div class="dk-sechead"><h2>Watching</h2></div><div class="dk-secbody"><div class="lv-watch">${l.watchers.map((w) => playerChip(w)).join('')}</div></div></section>` : ''}
    ${social ? `<h2 class="dk-parthead">Versus and social <span class="dk-sub">${esc(c.rangeLabel)}</span></h2>${renderSocial(social, c, { now: false })}` : ''}`;
}

// ── Fun stats ────────────────────────────────────────────────────────────────────────────────────────────────
/** The Highlights strip: the range's best cards, side by side (scrolls sideways on a phone). */
export function renderHighlights(f: FunData, c: PlayersCtx, title = 'Highlights'): string {
  const ins = highlights(f, c.minionName, c.rangeLabel);
  c.keep(ins);
  if (ins.length === 0) return '';
  return `<section class="fx-strip dk-in" aria-label="${esc(title)}">
    <div class="fx-striphead"><h2>${esc(title)}</h2><span class="dk-sub">${esc(c.rangeLabel)} · save any card as an image or copy its line</span></div>
    <div class="fx-row">${ins.map((x, i) => cardHtml(x, c.artUrl, i === 0 ? 'lg' : 'md')).join('')}</div>
  </section>`;
}

function topList(rows: Array<{ id: string; name: string | null; tag: string | null }>, value: (i: number) => string): string {
  return `<ol class="fx-top">${rows.map((r, i) => `<li>${playerChip(r)}<span class="dk-num">${value(i)}</span></li>`).join('')}</ol>`;
}

export function renderFun(f: FunData, c: PlayersCtx): string {
  const range = c.rangeLabel;
  const rec = f.records;
  const keep: Insight[] = [];
  const minionCards = rec.biggest.map((m) => minionInsight(m, c.minionName, range));
  keep.push(...minionCards);
  const peakCards = rec.peak.map((m) => minionInsight(m, c.minionName, range, 'peak'));
  keep.push(...peakCards);
  const groups: FunGroup[] = ['tribes', 'shop', 'combat'];
  const statCards = (g: FunGroup, agg: 'sum' | 'max') => FUN_STATS.filter((d) => d.group === g && d.agg === agg).map((d) => {
    const st = f.stats[d.key];
    const ins = st ? statInsight(d, st, range) : null;
    if (!ins || !st) return '';
    keep.push(ins);
    const since = trackedSince(st.since, f.from);
    const lead = agg === 'sum' ? topList(st.top.slice(0, 3), (i) => int(st.top[i]!.total)) : topList(st.top.slice(0, 3), (i) => int(st.top[i]!.best));
    const best = agg === 'sum' && st.best ? `<p class="fx-best">Best game: <b>${int(st.best.value)}</b> by ${esc(handleOf(st.best))}${st.best.at ? `, ${esc(dayOf(st.best.at))}` : ''}</p>` : '';
    return `<div class="fx-stat">${cardHtml(ins, c.artUrl, 'sm')}${since ? `<p class="fx-since">Tracked since ${esc(since)}</p>` : ''}${best}${lead}</div>`;
  }).join('');
  const byGroup = groups.map((g) => {
    const totals = statCards(g, 'sum');
    const records = statCards(g, 'max');
    if (!totals && !records) return '';
    return `<section class="dk-section dk-in"><div class="dk-sechead"><h2>${esc(FUN_GROUP_LABEL[g])}</h2><span class="dk-secaside">Totals for everyone, then the best single turn or fight</span></div>
      <div class="dk-secbody"><div class="fx-grid">${totals}${records}</div></div></section>`;
  }).join('');
  c.keep(keep);

  const longest = rec.longest.length ? topList(rec.longest, (i) => `${duration(rec.longest[i]!.ms)} <span class="dk-sub">${esc(dayOf(rec.longest[i]!.at))}</span>`) : '<p class="dk-empty">No timed games.</p>';
  const playtime = rec.playtime.length ? topList(rec.playtime, (i) => `${duration(rec.playtime[i]!.ms)} <span class="dk-sub">${int(rec.playtime[i]!.games)} games</span>`) : '<p class="dk-empty">No timed games.</p>';
  const rounds = rec.rounds.length ? topList(rec.rounds, (i) => `Round ${int(rec.rounds[i]!.wave)}`) : '<p class="dk-empty">None.</p>';
  const mvp = rec.mvp.length ? topList(rec.mvp, (i) => `${int(rec.mvp[i]!.damage)} <span class="dk-sub">${esc(rec.mvp[i]!.card)}</span>`) : '<p class="dk-empty">None.</p>';
  const peak = peakCards.length ? `<div class="fx-grid fx-grid-sm">${peakCards.slice(0, 3).map((x) => cardHtml(x, c.artUrl, 'sm')).join('')}</div>`
    : `<p class="fx-since">Tracking from ${esc(dayOf(`${PEAK_TRACKING_FROM}T12:00:00Z`))}: the biggest minion a board held at any point, not only at the end. It fills in as players finish games on the new build.</p>`;

  return `
    ${renderHighlights(f, c)}
    <div class="dk-stats dk-stats-4">
      <article class="dk-stat"><span class="dk-statlbl">Time played</span><span class="dk-statval">${duration(f.activeMs)}</span><span class="dk-statsub">${int(f.timedGames)} timed games</span></article>
      <article class="dk-stat"><span class="dk-statlbl">Average game</span><span class="dk-statval">${f.timedGames ? duration(f.activeMs / f.timedGames) : 'n/a'}</span><span class="dk-statsub">Lobby and Practice</span></article>
      <article class="dk-stat"><span class="dk-statlbl">Games</span><span class="dk-statval">${int(f.games)}</span><span class="dk-statsub">Lobby and Practice, with a final board</span></article>
      <article class="dk-stat"><span class="dk-statlbl">Players</span><span class="dk-statval">${int(f.players)}</span><span class="dk-statsub">In this range</span></article>
    </div>
    <section class="dk-section dk-in"><div class="dk-sechead"><h2>Biggest minions</h2><span class="dk-secaside">Attack plus Health on a final board</span></div>
      <div class="dk-secbody">${minionCards.length ? `<div class="fx-grid fx-grid-sm">${minionCards.map((x) => cardHtml(x, c.artUrl, 'sm')).join('')}</div>` : '<p class="dk-empty">No final boards in this range.</p>'}
        <h3 class="dk-h3">Peak minion <span class="dk-sub">any point of the game</span></h3>${peak}</div></section>
    <div class="dk-split">
      <section class="dk-section dk-in"><div class="dk-sechead"><h2>Most time played</h2></div><div class="dk-secbody">${playtime}</div></section>
      <section class="dk-section dk-in"><div class="dk-sechead"><h2>Longest games</h2></div><div class="dk-secbody">${longest}</div></section>
    </div>
    <div class="dk-split">
      <section class="dk-section dk-in"><div class="dk-sechead"><h2>Most rounds survived</h2></div><div class="dk-secbody">${rounds}</div></section>
      <section class="dk-section dk-in"><div class="dk-sechead"><h2>Top MVP damage</h2><span class="dk-secaside">One minion, one game</span></div><div class="dk-secbody">${mvp}</div></section>
    </div>
    ${byGroup || '<p class="dk-empty">No settled games with stats in this range.</p>'}
    <footer class="dk-notes">
      <h2>Where these come from</h2>
      <ul>
        <li>The counters are the game's own run tallies, sent with every settled Ranked, Practice and Versus game (the achievement counters). The tutorial and unrated lobbies are left out, and so are test accounts.</li>
        <li>Records from Career rows: the final board's biggest minion, the play clock, the round reached and the run's MVP. A clock over 4 hours is left out as an error.</li>
        <li>Live now: every counter on this page. Tracking from ${esc(dayOf(`${PEAK_TRACKING_FROM}T12:00:00Z`))}: the peak minion (needs the new game build).</li>
      </ul>
    </footer>`;
}
