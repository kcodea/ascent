/**
 * LIVE GAMES, the broadcast hub (owner 2026-12-03, approved mockup "Concept 5 · Auto-Director"; R-LIVE-ROOM-LIST-01).
 * Presentation only: `live/LiveGames.tsx` owns the reads (the shared live room listing, `liveRoomStore.ts`) and the
 * Watch path, and hands everything in.
 *
 *   FEATURED     one big banner: the featured game (`pickFeatured`: the heat order, held 30 s), the player's hero art
 *                from the left and, in a fight, the foe's from the right; LIVE + its event tag (Final 2 / Fight), "A vs B",
 *                round and phase, Health, Armor and tier (and, in a Final 2 only, the place as a number), WATCH LIVE,
 *                AUTO-DIRECTOR (watch it and keep following the hottest game), and the watchers.
 *   HOT RIGHT NOW  up to four cards from the listing's moments (`hotCards`): knockout, triple, final two, most watched,
 *                fight. Each: the tag, the name, round and phase, Health and tier, Watch and the watchers. Moments age out
 *                after 90 s.
 *   ALL GAMES · N  a compact three-column grid: portrait, crest, name, round and phase, Health, watchers. The whole row is
 *                the Watch button (no WATCH word, owner 2026-12-04); a row that cannot be watched says Joining / Full /
 *                Ended. The first eight; "See all N" opens the rest (and the pages past the first 30).
 *
 * No narration and no place in the lists (R-SPECTATE-COPY-01): compact values with icons only.
 *
 * Static paint. Hover lifts are one-shot transforms; nothing loops; no native tooltips; no own cursor.
 */
import { memo, useState } from 'react';
import { getHero, rankLabel } from '@game/sim';
import { Icon } from '../../Icon';
import { RankCrest } from '../../rank/RankBar';
import { heroPortrait, opponentSkins } from '../../skins/skins';
import { LIVE_PAGE, type LiveGameRow } from '../../live/liveRemote';
import { liveNameOf, liveWatchTargetOf } from '../../live/liveTargets';
import type { HotCard } from '../../live/liveRoom';
import {
  armorOf, EVENT_ICON, EVENT_LABEL, featuredTag, final2Place, foeHeroOf, foeOf, healthOf, momentLabel, shortStep, tierOf,
} from '../../live/liveRoomText';
import { PhButton, PhEmpty, PhPage, PhSection } from '../kit';
import './gamesPages.css';
import '../../live/liveRoom.css';

/** The most watchers a game takes (the Watch button reads "Full" past it; the server enforces the same cap). */
export const LIVE_WATCH_CAP = 20;
/** The grid's rows before "See all". */
export const GRID_PREVIEW = 8;

export interface LiveGamesPhProps {
  offline: boolean;
  /** The listing (the first page), or null before the first answer. */
  rows: readonly LiveGameRow[] | null;
  /** Games live in all. */
  total: number;
  failed: boolean;
  error: string | null;
  featured: LiveGameRow | null;
  hot: readonly HotCard[];
  /** A page past the first (See all), or null. */
  extra: { page: number; rows: readonly LiveGameRow[] | null } | null;
  joining: string | null;
  showOpp: boolean;
  onWatch: (r: LiveGameRow) => void;
  onAutoDirector: (r: LiveGameRow) => void;
  onPage: (next: number) => void;
  onRecent: () => void;
  onPlay: () => void;
}

/** The row's name lines. A player with no name goes out as the placeholder "Player": the hero they picked leads instead,
 *  so the row still says something. */
export function liveRowNames(name: string, heroName: string | null, room: boolean, picking: boolean): { title: string; sub: string | null } {
  const unnamed = !name.trim() || name.trim() === 'Player';
  if (unnamed) return heroName && !picking ? { title: heroName, sub: 'Anonymous player' } : { title: 'Anonymous player', sub: null };
  return { title: name, sub: room || picking ? null : heroName };
}

/** "12 live now" / "30+ live now" (a full page means there are more). */
export function liveCountText(n: number, page: number): string {
  if (page > 0) return `Page ${page + 1}`;
  return `${n}${n === LIVE_PAGE ? '+' : ''} live now`;
}

/** What a Watch button reads. */
const watchWord = (r: LiveGameRow, joining: string | null): string =>
  joining === r.game_id ? 'Joining' : r.phase === 'end' ? 'Ended' : r.spectators >= LIVE_WATCH_CAP ? 'Full' : 'Watch';
const canWatch = (r: LiveGameRow, joining: string | null): boolean => joining === null && r.phase !== 'end' && r.spectators < LIVE_WATCH_CAP;

const titleOf = (r: LiveGameRow): string => {
  const room = liveWatchTargetOf(r.game_id).kind === 'room';
  return liveRowNames(liveNameOf(r), getHero(r.hero_id)?.name ?? null, room, r.phase === 'hero').title;
};

export function LiveGamesPh(p: LiveGamesPhProps) {
  const [all, setAll] = useState(false);
  const rows = p.rows;
  let body: JSX.Element;
  if (p.offline) body = <PhSection><PhEmpty title="Live games are unavailable" /></PhSection>;
  else if (rows === null) {
    body = (
      <div className="lvr-loading" aria-busy="true">
        <div className="lvr-feat lvr-skel" />
        <PhSection><PhEmpty title={p.failed ? 'Live games are unavailable' : 'Finding live games'} /></PhSection>
      </div>
    );
  } else if (rows.length === 0) {
    // Never a dead end: a short friendly line and the two things to do instead.
    body = (
      <div className="lvp-quiet">
        <PhSection>
          <PhEmpty title="No live games"
            action={<span className="lvp-quietbtns"><PhButton variant="primary" onClick={p.onRecent}>Watch replays</PhButton><PhButton onClick={p.onPlay}>Play</PhButton></span>} />
        </PhSection>
      </div>
    );
  } else {
    const listed = p.extra ? p.extra.rows ?? [] : rows;
    const shown = all || p.extra ? listed : listed.slice(0, GRID_PREVIEW);
    const more = !all && !p.extra && rows.length > GRID_PREVIEW;
    const pager = (all || p.extra) && p.total > LIVE_PAGE;
    const page = p.extra?.page ?? 0;
    body = (
      <>
        {p.featured && <Featured r={p.featured} showOpp={p.showOpp} joining={p.joining} onWatch={p.onWatch} onAuto={p.onAutoDirector} />}
        {p.hot.length > 0 && (
          <section className="lvr-sec" aria-label="Hot right now">
            <h2 className="lvr-sechead"><Icon name="flame" />Hot right now</h2>
            <div className="lvr-hot" style={{ ['--n' as string]: String(p.hot.length) }}>
              {p.hot.map((h) => <HotTile key={h.row.game_id} h={h} showOpp={p.showOpp} joining={p.joining} onWatch={p.onWatch} />)}
            </div>
          </section>
        )}
        <section className="lvr-sec" aria-label="All games">
          <h2 className="lvr-sechead">All games · {Math.max(p.total, rows.length)}</h2>
          <div className="lvr-grid" role="list">
            {shown.map((r) => <GridRow key={r.game_id} r={r} showOpp={p.showOpp} joining={p.joining} onWatch={p.onWatch} />)}
            {more && (
              <button type="button" className="lvr-row lvr-seeall" onClick={() => setAll(true)}>
                See all {Math.max(p.total, rows.length)}<Icon name="chevron" />
              </button>
            )}
          </div>
          {pager && (
            <nav className="lvp-pager" aria-label="Pages">
              <PhButton size="s" disabled={page === 0} onClick={() => p.onPage(Math.max(0, page - 1))}>Previous</PhButton>
              <span>Page {page + 1}</span>
              <PhButton size="s" disabled={listed.length < LIVE_PAGE} onClick={() => p.onPage(page + 1)}>Next</PhButton>
            </nav>
          )}
        </section>
      </>
    );
  }
  const live = rows && rows.length > 0 ? Math.max(p.total, rows.length) : 0;
  const actions = live > 0 ? <span className="lvr-count"><i aria-hidden="true" />{live} live now</span> : undefined;
  return (
    <PhPage className="lvp lvr" wide title="Live Games" actions={actions}>
      {p.error && <div className="lvp-error" role="alert">{p.error}</div>}
      {body}
    </PhPage>
  );
}

const Featured = memo(function Featured({ r, showOpp, joining, onWatch, onAuto }: {
  r: LiveGameRow; showOpp: boolean; joining: string | null; onWatch: (r: LiveGameRow) => void; onAuto: (r: LiveGameRow) => void;
}) {
  const skins = opponentSkins(showOpp, r.cosmetics);
  const art = heroPortrait(r.hero_id, skins);
  const foe = foeOf(r);
  const foeHero = foeHeroOf(r);
  const foeArt = foeHero ? heroPortrait(foeHero, null) : undefined;
  const name = titleOf(r);
  const h = healthOf(r);
  const a = armorOf(r);
  const t = tierOf(r);
  const place = final2Place(r);
  const tag = featuredTag(r);
  return (
    <section className={`lvr-feat${foeArt ? ' duo' : ''}`} aria-label={`Featured game: ${name}`}>
      {art && <img className="lvr-feat-art l" src={art} alt="" draggable={false} decoding="sync" />}
      {foeArt && <img className="lvr-feat-art r" src={foeArt} alt="" draggable={false} decoding="sync" />}
      <div className="lvr-feat-shade" aria-hidden="true" />
      <div className="lvr-feat-who l">
        <RankCrest divisionIndex={r.division_index} size="row" />
        <span><b>{name}</b><small>{rankLabel({ divisionIndex: r.division_index, points: r.rank_points })}</small></span>
      </div>
      {foe && (
        <div className="lvr-feat-who r">
          <span><b>{foe}</b>{foeHero && getHero(foeHero) && <small>{getHero(foeHero)!.name}</small>}</span>
        </div>
      )}
      <div className="lvr-feat-c">
        <div className="lvr-feat-kick">
          <span className="lvr-live"><i aria-hidden="true" />Live</span>
          {tag && <span className={`lvr-tag t-${tag}`}><Icon name={EVENT_ICON[tag]} />{EVENT_LABEL[tag]}</span>}
        </div>
        <h2 className="lvr-feat-title">{foe ? <>{name}<span className="vs">vs</span>{foe}</> : name}</h2>
        <div className="lvr-feat-stats">
          <span className="lvr-stat">{shortStep(r)}</span>
          {h != null && <span className="lvr-hp"><Icon name="heartPill" />{h}</span>}
          {a != null && a > 0 && <span className="lvr-arm"><Icon name="armor" />{a}</span>}
          {t != null && <span className="lvr-stat">Tier {t}</span>}
          {place && <span className="lvr-stat lvr-place"><Icon name="crown" />{place}</span>}
        </div>
        <div className="lvr-feat-acts">
          <PhButton variant="primary" size="l" disabled={!canWatch(r, joining)} onClick={() => onWatch(r)} aria-label={`Watch ${name} live`}>
            <Icon name="eye" />{joining === r.game_id ? 'Joining' : 'Watch live'}
          </PhButton>
          <PhButton size="l" disabled={!canWatch(r, joining)} onClick={() => onAuto(r)} aria-label="Auto-Director: watch the hottest game and follow it">
            <Icon name="up" />Auto-Director
          </PhButton>
        </div>
        <div className="lvr-watchers" aria-label={`${r.spectators} watching`}><Icon name="eye" />{r.spectators}</div>
      </div>
    </section>
  );
});

const HotTile = memo(function HotTile({ h, showOpp, joining, onWatch }: { h: HotCard; showOpp: boolean; joining: string | null; onWatch: (r: LiveGameRow) => void }) {
  const r = h.row;
  const art = heroPortrait(r.hero_id, opponentSkins(showOpp, r.cosmetics));
  const hp = healthOf(r);
  const a = armorOf(r);
  const t = tierOf(r);
  return (
    <article className={`lvr-hc t-${h.kind}`} aria-label={momentLabel(h.kind, titleOf(r))}>
      {art && <img className="lvr-hc-art" src={art} alt="" draggable={false} decoding="sync" loading="lazy" />}
      <div className="lvr-hc-in">
        <span className={`lvr-tag t-${h.kind}`}><Icon name={EVENT_ICON[h.kind]} />{EVENT_LABEL[h.kind]}</span>
        <span className="lvr-hc-name">{titleOf(r)}</span>
        <span className="lvr-hc-stats">
          <span className={`lvr-hc-step${r.phase === 'combat' ? ' fight' : ''}`}>{r.phase === 'combat' ? <Icon name="sword" /> : <i className="lvr-dot" aria-hidden="true" />}{shortStep(r)}</span>
          {hp != null && <span className="lvr-hp"><Icon name="heartPill" />{hp}</span>}
          {a != null && a > 0 && <span className="lvr-arm"><Icon name="armor" />{a}</span>}
          {t != null && <span className="lvr-stat">T{t}</span>}
        </span>
        <span className="lvr-hc-foot">
          <PhButton variant="primary" size="s" disabled={!canWatch(r, joining)} onClick={() => onWatch(r)} aria-label={`Watch ${titleOf(r)}`}>{watchWord(r, joining)}</PhButton>
          <span className="lvr-watchers" aria-label={`${r.spectators} watching`}><Icon name="eye" />{r.spectators}</span>
        </span>
      </div>
    </article>
  );
});

const GridRow = memo(function GridRow({ r, showOpp, joining, onWatch }: { r: LiveGameRow; showOpp: boolean; joining: string | null; onWatch: (r: LiveGameRow) => void }) {
  const skins = opponentSkins(showOpp, r.cosmetics);
  const h = healthOf(r);
  const name = titleOf(r);
  const ok = canWatch(r, joining);
  const art = heroPortrait(r.hero_id, skins);
  // The whole row is the Watch button (owner 2026-12-04: "watch is maybe redundant since you should just be able to click
  // the match pill to join as a spectator"); only a row that cannot be watched says why (Joining / Full / Ended).
  const word = watchWord(r, joining);
  const why = word === 'Watch' ? null : word;
  return (
    <button type="button" role="listitem" className={`lvr-row lvr-rowgo${why ? ' why' : ''}${r.phase === 'end' ? ' ended' : ''}`} disabled={!ok} onClick={() => onWatch(r)}
      aria-label={ok ? `Watch ${name}` : `${name}${why ? `, ${why}` : ''}`}>
      {art && <img className="lvr-row-art" src={art} alt="" draggable={false} decoding="sync" />}
      <RankCrest divisionIndex={r.division_index} size="row" />
      <span className="lvr-row-name">{name}</span>
      <span className={`lvr-row-step${r.phase === 'combat' ? ' fight' : ''}`}>
        {r.phase === 'combat' ? <Icon name="sword" /> : <i className="lvr-dot" aria-hidden="true" />}
        {shortStep(r)}
      </span>
      {h != null ? <span className="lvr-hp sm"><Icon name="heartPill" />{h}</span> : <span />}
      <span className="lvr-watchers sm" aria-label={`${r.spectators} watching`}><Icon name="eye" />{r.spectators}</span>
      {why && <span className="lvr-why">{why}</span>}
    </button>
  );
});
