/**
 * THE THEATER: the spectate screen's Live Games rail and spectator bar (owner 2026-12-03, approved mockup "Concept 1 ·
 * Theater Rail"; R-SPECTATE-THEATER-01, R-SPECTATE-LIVERAIL-01). While a live lobby game is watched (desktop and tablet; a
 * phone keeps the plain watch screen), the game is drawn a little smaller and the room around it fills with:
 *
 *   THE RAIL (right)   who I watch (portrait, WATCHING, name, rank, mode, watchers), PREV (Q) / NEXT (E), LEAVE; then
 *                      LIVE GAMES · N live with the HOTTEST / FRIENDS / RANKED / DUOS tabs and a tile per game (portrait,
 *                      name, crest, round · phase, Health + Armor, tier, place, watchers, the moment's tag, its number
 *                      key). Hover a tile for its peek card; click it (or the peek's WATCH THIS GAME, or its number) to
 *                      switch. Tab (or the handle) hides and shows the rail; hidden, the game is full size again.
 *   THE STRIP (under the game)  Jump to Final 2s, Auto-follow the hottest game, the keys.
 *
 * WHY THE RAIL IS ON THE RIGHT (the mockup drew it on the left): the stage's coordinate rule (stage.ts) is that its
 * origin is the window's top-left, which every bubble, ping, inspect popup and FX conversion relies on. The theater keeps
 * that rule by shrinking the stage about its top-left corner, so the room it frees is at the right and the bottom.
 *
 * TRAFFIC: tiles read the shared live listing only (R-LIVE-ROOM-POLL-01); only the watched game streams.
 * IN THE STAGE, NOT OVER IT: the rail is portalled into the stage (stageHost) like every other layer, so it is laid out
 * in layout px and scaled with the stage's fit on a small window; it takes the inverse of the theater's own scale, so
 * the shrink never shrinks the rail. Its sizes are computed in layout px (`theaterBox` of the layout viewport).
 * PERF: static paint; tiles are memoised with stable props; the stage's shrink is one `scale` change eased on the
 * compositor; nothing is read per frame (the layout viewport once per stage change, a tile's rect once per hover).
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { getHero, rankLabel } from '@game/sim';
import { heroThumb } from '../art';
import { Icon } from '../Icon';
import { LbHeroFrame } from '../LadderBits';
import { RankCrest } from '../rank/RankBar';
import { sfx } from '../sfx';
import { heroPortrait, opponentSkins } from '../skins/skins';
import { frameIdOf } from '../portraitFrame/PortraitFrame';
import { clearStageTheater, onStageChange, setStageTheater, stageBaseScale, stageHost, stageViewport } from '../stage';
import { isPhone } from '../deviceClass';
import { keyLabel, matchesAction, useKeybinds } from '../keybinds/keybinds';
import { useGame } from '../store';
import { useSpectate } from '../versus/spectate';
import { useWatchers } from '../versus/watchers';
import { useFriends } from '../friends/friendsStore';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';
import type { LiveGameRow } from './liveRemote';
import { freshEvents, tagOf, type LiveEvent } from './liveRoom';
import { useLiveRoom, useLiveRoomLease } from './liveRoomStore';
import { armorOf, EVENT_ICON, EVENT_LABEL, foeOf, healthOf, placeLine, popupLine, shortStep, tierOf } from './liveRoomText';
import { liveModeLabel, liveNameOf } from './liveTargets';
import { leaveLiveGame, useLiveWatch } from './liveWatch';
import { switchLiveGame, useLiveSwitch } from './liveSwitch';
import { autoFollowTarget, gameAtKey, RAIL_TABS, railRows, stepGame, theaterBox, type RailTab } from './liveTheaterLogic';
import { setSpectatorPrefs, useSpectatorPrefs } from './spectatorPrefs';
import './liveRoom.css';
import './liveTheater.css';

/** The most watchers a game takes. */
const CAP = 20;
const TAB_KEY = 'ascent.liveRail.tab';
const readTab = (): RailTab => {
  try { const v = localStorage.getItem(TAB_KEY); return RAIL_TABS.some((t) => t.id === v) ? (v as RailTab) : 'hottest'; } catch { return 'hottest'; }
};

/** The watch screen of a live LOBBY game is up (not a Versus room's stands, which have their own switcher). */
export function useTheaterOn(): boolean {
  const game = useLiveWatch((s) => !!s.game);
  const active = useSpectate((s) => s.active);
  const versusScreen = useGame((s) => s.run.mode === 'versus');
  const switching = useLiveSwitch((s) => !!s.to);
  return ((game && active) || switching) && !versusScreen && !isPhone();
}

export function LiveTheater(): JSX.Element | null {
  const on = useTheaterOn();
  useLiveRoomLease(on);
  const railOpen = useSpectatorPrefs((s) => s.railOpen);
  // The layout viewport (layout px): read once per stage change (a resize), never per frame.
  const [view, setView] = useState(stageViewport);
  useEffect(() => (on ? onStageChange(() => setView(stageViewport())) : undefined), [on]);
  const box = useMemo(() => theaterBox(view.w, view.h), [view]);
  // The stage's shrink: one write per change (open, close, resize), eased by CSS.
  useLayoutEffect(() => {
    if (!on) { clearStageTheater(); return; }
    setStageTheater(railOpen ? box.k : 1);
  }, [on, railOpen, box.k]);
  useEffect(() => () => clearStageTheater(), []);
  if (!on || typeof document === 'undefined') return <LiveSwitchVeil />;
  const style = { '--lvt-rail': `${box.rail}px`, '--lvt-strip': `${box.strip}px` } as CSSProperties;
  return (
    <>
      {createPortal(
        <div className={`lvt${railOpen ? ' open' : ' shut'}`} style={style}>
          <TheaterRail />
          <TheaterStrip />
          <button type="button" className="lvt-handle" aria-label="Show the Live Games rail (Tab)" aria-expanded={railOpen}
            onClick={() => { sfx.tick(); setSpectatorPrefs({ railOpen: true }); }} tabIndex={railOpen ? -1 : 0}>
            <Icon name="eye" /><span>Live</span><kbd>Tab</kbd>
          </button>
        </div>,
        stageHost(),
      )}
      <LiveSwitchVeil />
    </>
  );
}

/** The rail: who I watch, then every live game. */
function TheaterRail(): JSX.Element {
  const room = useLiveRoom();
  const watched = useLiveWatch((s) => s.game);
  const friends = useFriends((s) => s.list?.friends);
  const showOpp = useShowOpponentCosmetics();
  const [tab, setTab] = useState<RailTab>(readTab);
  const [peek, setPeek] = useState<{ row: LiveGameRow; top: number } | null>(null);
  const railRef = useRef<HTMLElement>(null);
  const friendGames = useMemo(() => new Set((friends ?? []).map((f) => f.watchId).filter((x): x is string => !!x)), [friends]);
  const rows = room.rows ?? [];
  const order = useMemo(() => railRows(rows, tab, friendGames), [rows, tab, friendGames]);
  const total = Math.max(room.total, rows.length);
  // The watched game's freshest listing (its own row, else the socket's).
  const me = rows.find((r) => r.game_id === watched?.game_id) ?? watched;
  const pickTab = (t: RailTab): void => {
    sfx.tick();
    setTab(t);
    try { localStorage.setItem(TAB_KEY, t); } catch { /* a convenience only */ }
  };
  const go = useCallback((r: LiveGameRow): void => {
    if (r.phase === 'end' || r.spectators >= CAP) { sfx.deny?.(); return; }
    sfx.pulse();
    setPeek(null);
    void switchLiveGame(r);
  }, []);
  const hover = useCallback((r: LiveGameRow | null, el: HTMLElement | null): void => {
    if (!r || !el) { setPeek(null); return; }
    const rail = railRef.current?.getBoundingClientRect();
    const t = el.getBoundingClientRect(); // once per hover, never per frame
    // Screen px to the rail's own layout px (it is drawn at the stage's fit, without the theater's shrink).
    setPeek({ row: r, top: Math.max(8, (t.top - (rail?.top ?? 0)) / stageBaseScale()) });
  }, []);

  // THE KEYS (fixed, shown on the rail): Tab hides / shows, Q / E step through the tab, 1 to 9 jump to a tile.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (useGame.getState().gameMenuOpen) return;
      const key = e.key;
      let hit: LiveGameRow | null = null;
      if (key === 'Tab') {
        e.preventDefault(); e.stopPropagation();
        sfx.tick();
        setSpectatorPrefs({ railOpen: !useSpectatorPrefs.getState().railOpen });
        return;
      }
      const watchedId = useLiveWatch.getState().game?.game_id ?? null;
      // Prev / Next are the spectator's own rebindable keys (Settings > Keybindings, Q and E by default).
      if (matchesAction('spectatePrev', e)) hit = stepGame(order, watchedId, -1);
      else if (matchesAction('spectateNext', e)) hit = stepGame(order, watchedId, 1);
      else if (/^[1-9]$/.test(key) && useSpectatorPrefs.getState().railOpen) hit = gameAtKey(order, key);
      else return;
      e.preventDefault(); e.stopPropagation();
      if (hit && hit.game_id !== watchedId) go(hit);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [order, go]);

  // AUTO-FOLLOW (R-SPECTATE-PREFS-01): follow the featured game when it changes (the featured hold is the anti-flicker).
  const autoFollow = useSpectatorPrefs((s) => s.autoFollow);
  const featuredId = room.featured?.gameId ?? null;
  useEffect(() => {
    const target = autoFollowTarget(autoFollow, room.featured, watched?.game_id ?? null);
    const row = target ? rows.find((r) => r.game_id === target) : undefined;
    if (row && row.spectators < CAP) void switchLiveGame(row);
    // Only a change of the featured game (or turning it on) acts: never a re-render.
  }, [autoFollow, featuredId]);

  const prev = stepGame(order, watched?.game_id ?? null, -1);
  const next = stepGame(order, watched?.game_id ?? null, 1);
  return (
    <aside ref={railRef} className="lvt-rail" aria-label="Live games">
      {me && <WatchingHead r={me} showOpp={showOpp} prev={prev} next={next} onGo={go} />}
      <div className="lvt-railhead">
        <h2>Live games</h2>
        <span className="lvt-live"><i aria-hidden="true" />{total} live</span>
      </div>
      <div className="lvt-tabs" role="tablist" aria-label="Live games">
        {RAIL_TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`lvt-tab${tab === t.id ? ' on' : ''}`} onClick={() => pickTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div className="lvt-tiles" role="list" onMouseLeave={() => setPeek(null)}>
        {order.length === 0 && (
          <div className="lvt-empty">{room.rows === null ? 'Finding live games' : tab === 'friends' ? 'None of your friends are playing right now.' : 'No games here right now.'}</div>
        )}
        {order.map((r, i) => (
          <RailTile key={r.game_id} r={r} n={i < 9 ? i + 1 : null} watching={r.game_id === watched?.game_id} tag={tagOf(r, room.events, room.at)}
            showOpp={showOpp} onGo={go} onHover={hover} />
        ))}
      </div>
      <div className="lvt-railfoot">
        <span><Icon name="eye" />{rows.reduce((n, r) => n + r.spectators, 0)} people watching</span>
        <span className="lvt-footkeys"><NavKeys />prev / next<kbd>1</kbd>-<kbd>9</kbd>jump<kbd>Tab</kbd>hide</span>
      </div>
      {peek && <PeekCard r={peek.row} top={peek.top} watching={peek.row.game_id === watched?.game_id} onGo={go} />}
    </aside>
  );
}

/** The Prev / Next keys as bound (Settings > Keybindings; Q and E by default). */
function useNavKeys(): { prev: string; next: string } {
  const prev = useKeybinds((k) => keyLabel(k.binds.spectatePrev[0]));
  const next = useKeybinds((k) => keyLabel(k.binds.spectateNext[0]));
  return { prev, next };
}
function NavKeys(): JSX.Element {
  const k = useNavKeys();
  return <><kbd>{k.prev}</kbd><kbd>{k.next}</kbd></>;
}

/** Who I am watching: the top of the rail. */
const WatchingHead = memo(function WatchingHead({ r, showOpp, prev, next, onGo }: {
  r: LiveGameRow; showOpp: boolean; prev: LiveGameRow | null; next: LiveGameRow | null; onGo: (r: LiveGameRow) => void;
}) {
  const skins = opponentSkins(showOpp, r.cosmetics);
  const stands = useWatchers((s) => s.list.length);
  const keys = useNavKeys();
  const watchers = Math.max(r.spectators, stands + 1);
  return (
    <div className="lvt-watching">
      <div className="lvt-who">
        <span className="lvt-port"><LbHeroFrame heroId={r.hero_id} art={heroThumb(heroPortrait(r.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
        <span className="lvt-whotext">
          <small>Watching</small>
          <b>{liveNameOf(r)}</b>
          <span className="lvt-rank"><RankCrest divisionIndex={r.division_index} size="row" />{rankLabel({ divisionIndex: r.division_index, points: r.rank_points })} · {liveModeLabel(r) ?? 'Ranked'}</span>
        </span>
        <span className="lvt-eyes" aria-label={`${watchers} watching`}><Icon name="eye" />{watchers}</span>
      </div>
      <div className="lvt-nav">
        <button type="button" className="lvt-navbtn" disabled={!prev} onClick={() => prev && onGo(prev)} aria-label={prev ? `Previous game: ${liveNameOf(prev)} (${keys.prev})` : 'Previous game'}>
          <Icon name="chevron" /><kbd>{keys.prev}</kbd>Prev
        </button>
        <button type="button" className="lvt-navbtn nx" disabled={!next} onClick={() => next && onGo(next)} aria-label={next ? `Next game: ${liveNameOf(next)} (${keys.next})` : 'Next game'}>
          Next<kbd>{keys.next}</kbd><Icon name="chevron" />
        </button>
        <button type="button" className="lvt-navbtn leave" onClick={() => { sfx.pulse(); leaveLiveGame(true); }}>Leave</button>
      </div>
    </div>
  );
});

/** One live game on the rail. Memoised: a listing re-renders only the tiles whose row changed. */
const RailTile = memo(function RailTile({ r, n, watching, tag, showOpp, onGo, onHover }: {
  r: LiveGameRow; n: number | null; watching: boolean; tag: ReturnType<typeof tagOf>; showOpp: boolean;
  onGo: (r: LiveGameRow) => void; onHover: (r: LiveGameRow | null, el: HTMLElement | null) => void;
}) {
  const skins = opponentSkins(showOpp, r.cosmetics);
  const h = healthOf(r);
  const a = armorOf(r);
  const t = tierOf(r);
  const place = placeLine(r);
  const kind = watching ? 'watching' : tag;
  const name = liveNameOf(r);
  return (
    <button type="button" role="listitem" className={`lvt-tile${watching ? ' on' : ''}${kind ? ` t-${kind}` : ''}`} aria-current={watching || undefined}
      aria-label={`${watching ? 'Watching' : 'Watch'} ${name}${n ? ` (${n})` : ''}`}
      onClick={() => { if (!watching) onGo(r); }} onMouseEnter={(e) => onHover(r, e.currentTarget)} onFocus={(e) => onHover(r, e.currentTarget)}>
      <span className="lvt-port"><LbHeroFrame heroId={r.hero_id} art={heroThumb(heroPortrait(r.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
      {kind && <span className={`lvr-tag t-${kind} lvt-tag`}><Icon name={EVENT_ICON[kind]} />{EVENT_LABEL[kind]}</span>}
      <span className="lvt-tilemain">
        <span className="lvt-tilename"><b>{name}</b><RankCrest divisionIndex={r.division_index} size="row" /></span>
        <span className={`lvt-step${r.phase === 'combat' ? ' fight' : ''}`}>{r.phase === 'combat' ? <Icon name="sword" /> : <i className="lvr-dot" aria-hidden="true" />}{shortStep(r)}</span>
        <span className="lvt-vitals">
          {h != null && <span className="lvr-hp"><Icon name="heartPill" />{h}</span>}
          {a != null && a > 0 && <span className="lvt-arm"><Icon name="armor" />{a}</span>}
          {t != null && <span className="lvt-dim">T{t}</span>}
          {place && <span className="lvt-dim">{place}</span>}
        </span>
      </span>
      <span className="lvt-tileside">
        {n && <kbd>{n}</kbd>}
        <span className="lvr-watchers"><Icon name="eye" />{r.spectators}</span>
      </span>
    </button>
  );
}, (a, b) => a.n === b.n && a.watching === b.watching && a.tag === b.tag && a.showOpp === b.showOpp && a.onGo === b.onGo && a.onHover === b.onHover
  && tileSig(a.r) === tileSig(b.r));

/** What a tile draws from its row: every listing hands in NEW row objects, so the tile compares this instead and a game
 *  whose listing did not change is not re-rendered (or repainted). */
function tileSig(r: LiveGameRow): string {
  return `${r.game_id}|${r.display_name}|${r.hero_id}|${r.division_index}|${r.round}|${r.phase}|${r.spectators}|${r.players ?? ''}|${JSON.stringify(r.status ?? null)}|${JSON.stringify(r.cosmetics ?? null)}`;
}

/** The hover peek: the game in a few lines and a big Watch. Beside the rail, level with the tile. */
function PeekCard({ r, top, watching, onGo }: { r: LiveGameRow; top: number; watching: boolean; onGo: (r: LiveGameRow) => void }): JSX.Element {
  const foe = foeOf(r);
  const h = healthOf(r);
  const place = placeLine(r);
  const full = r.spectators >= CAP;
  return (
    <div className="lvt-peek" style={{ top }} role="dialog" aria-label={`${liveNameOf(r)}: game preview`}>
      <div className="lvt-peekhead">
        {r.phase === 'combat' ? <span className="lvr-tag t-fight"><Icon name="sword" />Fight</span> : null}
        <b>{liveNameOf(r)}</b>
      </div>
      <dl>
        <div><dt>{r.phase === 'hero' ? 'Hero Select' : `Round ${r.round} · ${r.phase === 'combat' ? (foe ? `Fighting ${foe}` : 'Fighting') : 'Shopping'}`}</dt><dd>{place ?? ''}</dd></div>
        <div><dt>Health</dt><dd>{h ?? '?'}{armorOf(r) ? ` + ${armorOf(r)} Armor` : ''}</dd></div>
        <div><dt>{rankLabel({ divisionIndex: r.division_index, points: r.rank_points })} · {r.rating}</dt><dd><Icon name="eye" />{r.spectators}</dd></div>
        <div><dt>Hero</dt><dd>{getHero(r.hero_id)?.name ?? ''}</dd></div>
      </dl>
      <button type="button" className="lvt-peekgo" disabled={watching || full || r.phase === 'end'} onClick={() => onGo(r)}>
        {watching ? 'Watching now' : full ? 'Full' : 'Watch this game'}
      </button>
    </div>
  );
}

/** How many moments the strip shows. */
export const ARENA_MOMENTS = 3;

/** Under the game: AROUND THE ARENA (the newest moments in other games, each with Watch), the follow switches, the keys. */
function TheaterStrip(): JSX.Element {
  const jump = useSpectatorPrefs((s) => s.jumpFinal2);
  const follow = useSpectatorPrefs((s) => s.autoFollow);
  const events = useLiveRoom((s) => s.events);
  const rows = useLiveRoom((s) => s.rows);
  const at = useLiveRoom((s) => s.at);
  const watchedId = useLiveWatch((s) => s.game?.game_id ?? null);
  const moments = useMemo(() => {
    const byId = new Map((rows ?? []).map((r) => [r.game_id, r]));
    const seen = new Set<string>();
    return freshEvents(events, at).filter((e) => {
      if (e.gameId === watchedId || !byId.has(e.gameId) || byId.get(e.gameId)!.phase === 'end' || seen.has(e.gameId)) return false;
      seen.add(e.gameId);
      return true;
    }).slice(0, ARENA_MOMENTS).map((e) => ({ e, r: byId.get(e.gameId)! }));
  }, [events, rows, at, watchedId]);
  return (
    <div className="lvt-strip" role="group" aria-label="Spectator controls">
      <div className="lvt-arena" aria-label="Around the arena">
        <span className="lvt-arenahead"><i className="lvr-dot" aria-hidden="true" />Around the arena</span>
        {moments.length === 0 && <span className="lvt-arenaquiet">Quiet for now. Knockouts, triples and final twos show here.</span>}
        {moments.map(({ e, r }) => (
          <Moment key={`${e.kind}${e.gameId}${e.at}`} e={e} r={r} />
        ))}
      </div>
      <span className="lvt-toggles">
        <Toggle on={jump} label="Jump to Final 2s" onFlip={() => setSpectatorPrefs({ jumpFinal2: !jump })} />
        <Toggle on={follow} label="Auto-follow the hottest game" onFlip={() => setSpectatorPrefs({ autoFollow: !follow })} />
      </span>
      <span className="lvt-keys"><kbd>1</kbd>-<kbd>9</kbd> jump to a game · <NavKeys /> prev / next</span>
    </div>
  );
}

/** One moment in another game: the player, the tag, what happened, Watch. */
const Moment = memo(function Moment({ e, r }: { e: LiveEvent; r: LiveGameRow }) {
  const showOpp = useShowOpponentCosmetics();
  const skins = opponentSkins(showOpp, r.cosmetics);
  return (
    <button type="button" className={`lvt-moment t-${e.kind}`} onClick={() => { sfx.pulse(); void switchLiveGame(r); }} aria-label={`${popupLine(e.kind, liveNameOf(r))}. Watch`}>
      <span className="lvt-port sm"><LbHeroFrame heroId={r.hero_id} art={heroThumb(heroPortrait(r.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
      <span className="lvt-momenttext">
        <span className={`lvr-tag t-${e.kind}`}><Icon name={EVENT_ICON[e.kind]} />{EVENT_LABEL[e.kind]}</span>
        <b>{liveNameOf(r)}</b>
        <small>{shortStep(r)}{placeLine(r) ? ` · ${placeLine(r)}` : ''}</small>
      </span>
      <span className="lvt-momentgo">Watch</span>
    </button>
  );
});

function Toggle({ on, label, onFlip }: { on: boolean; label: string; onFlip: () => void }): JSX.Element {
  return (
    <button type="button" role="switch" aria-checked={on} className={`lvt-toggle${on ? ' on' : ''}`} onClick={() => { sfx.tick(); onFlip(); }}>
      <i aria-hidden="true"><b /></i>{label}
    </button>
  );
}

/** Between two games: a veil names the game being joined (opacity only, one-shot). */
export function LiveSwitchVeil(): JSX.Element | null {
  const to = useLiveSwitch((s) => s.to);
  const showOpp = useShowOpponentCosmetics();
  if (!to || typeof document === 'undefined') return null;
  const skins = opponentSkins(showOpp, to.cosmetics);
  return createPortal(
    <div className="lvt-veil" role="status" aria-live="polite">
      <span className="lvt-port big"><LbHeroFrame heroId={to.hero_id} art={heroThumb(heroPortrait(to.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
      <small>Now watching</small>
      <b>{liveNameOf(to)}</b>
      <span>{shortStep(to)}{placeLine(to) ? ` · ${placeLine(to)}` : ''}</span>
    </div>,
    stageHost(),
  );
}
