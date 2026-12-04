/**
 * THE THEATER: the spectate screen's Live Games rail (owner 2026-12-03, approved mockup "Concept 1 · Theater Rail";
 * R-SPECTATE-THEATER-01, R-SPECTATE-LIVERAIL-01). MINIMAL since 2026-12-04 (owner: "make it as minimal as possible
 * while being easy to use. The bottom bar area looks confusing with the side panel"; R-SPECTATE-THEATER-02): while a live
 * game is watched (desktop and tablet; a phone keeps the plain watch screen) the screen holds the board, ONE slim rail
 * at the right that Tab hides, and my own small plate at the top left. Nothing else is permanent.
 *
 *   THE RAIL   who I watch (portrait, name, crest, watchers) and Leave; LIVE · N with the Auto (auto-director) switch;
 *              the HOTTEST / FRIENDS / RANKED / DUOS tabs; a compact tile per game (portrait, name, crest, round and
 *              phase, Health, Armor, tier, watchers, and the tag of its freshest moment, which is where other games'
 *              moments live now). Hover a tile for its peek card; click it to switch. The keys (Q / E prev / next,
 *              1 to 9 jump, Tab hide) are shown only while the pointer is on the rail.
 *   THE GAME   lays out beside the rail at full height, as in a window that much narrower (stage.ts `setStageTheater`).
 *
 * AUTO-FOLLOW follows the auto-director (R-SPECTATE-DIRECTOR-01, `pickDirected`): the viewer's focuses from Settings,
 * the hottest game when none is chosen, held 30 s so it never flickers.
 * TRAFFIC: tiles read the shared live listing only (R-LIVE-ROOM-POLL-01); only the watched game streams.
 * IN THE STAGE: the rail is portalled into the stage (stageHost) like every other layer, laid out in layout px past the
 * stage's right edge, so it scales with the stage's fit.
 * PERF: static paint; tiles are memoised with stable props; nothing is read per frame (the window once per stage change,
 * a tile's rect once per hover).
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { getHero } from '@game/sim';
import { heroThumb } from '../art';
import { Icon } from '../Icon';
import { LbHeroFrame } from '../LadderBits';
import { RankCrest } from '../rank/RankBar';
import { sfx } from '../sfx';
import { heroPortrait, opponentSkins } from '../skins/skins';
import { frameIdOf } from '../portraitFrame/PortraitFrame';
import { clearStageTheater, onStageChange, setStageTheater, stageBaseScale, stageHost } from '../stage';
import { isPhone } from '../deviceClass';
import { keyLabel, matchesAction, useKeybinds } from '../keybinds/keybinds';
import { useGame } from '../store';
import { useSpectate } from '../versus/spectate';
import { useWatchers } from '../versus/watchers';
import { useFriends } from '../friends/friendsStore';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';
import type { LiveGameRow } from './liveRemote';
import { pickDirected, tagOf, type Featured } from './liveRoom';
import { useLiveRoom, useLiveRoomLease } from './liveRoomStore';
import { armorOf, EVENT_ICON, EVENT_LABEL, healthOf, shortStep, tierOf } from './liveRoomText';
import { liveNameOf } from './liveTargets';
import { leaveLiveGame, useLiveWatch } from './liveWatch';
import { switchLiveGame, useLiveSwitch } from './liveSwitch';
import { autoFollowTarget, gameAtKey, RAIL_TABS, railRows, stepGame, theaterRailPx, type RailTab } from './liveTheaterLogic';
import { setSpectatorPrefs, useSpectatorPrefs } from './spectatorPrefs';
import './liveRoom.css';
import './liveTheater.css';

/** The most watchers a game takes. */
const CAP = 20;
const TAB_KEY = 'ascent.liveRail.tab';
const readTab = (): RailTab => {
  try { const v = localStorage.getItem(TAB_KEY); return RAIL_TABS.some((t) => t.id === v) ? (v as RailTab) : 'hottest'; } catch { return 'hottest'; }
};
const windowPx = (): { w: number; h: number } => (typeof window === 'undefined' ? { w: 1920, h: 1080 } : { w: window.innerWidth, h: window.innerHeight });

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
  // The window (screen px): read once per stage change (a resize), never per frame.
  const [win, setWin] = useState(windowPx);
  const [scale, setScale] = useState(stageBaseScale);
  useEffect(() => (on ? onStageChange(() => {
    setWin((w) => { const n = windowPx(); return n.w === w.w && n.h === w.h ? w : n; });
    setScale(stageBaseScale());
  }) : undefined), [on]);
  const rail = useMemo(() => theaterRailPx(win.w, win.h), [win]);
  // The rail's room: one re-fit per change (open, close, resize).
  useLayoutEffect(() => {
    if (!on) { clearStageTheater(); return; }
    setStageTheater(railOpen ? rail : 0);
    setScale(stageBaseScale()); // the re-fit just published, before the listener below was attached
  }, [on, railOpen, rail]);
  useEffect(() => () => clearStageTheater(), []);
  useAutoFollow(on);
  if (!on || typeof document === 'undefined') return <LiveSwitchVeil />;
  // The rail's width in layout px (it is drawn in the stage, at the fit's scale).
  const style = { '--lvt-rail': `${rail / scale}px` } as CSSProperties;
  return (
    <>
      {createPortal(
        <div className={`lvt${railOpen ? ' open' : ' shut'}`} style={style}>
          <TheaterRail />
          <button type="button" className="lvt-handle" aria-label="Show the Live Games rail (Tab)" aria-expanded={railOpen}
            onClick={() => { sfx.tick(); setSpectatorPrefs({ railOpen: true }); }} tabIndex={railOpen ? -1 : 0}>
            <Icon name="eye" /><span>Live</span>
          </button>
        </div>,
        stageHost(),
      )}
      <LiveSwitchVeil />
    </>
  );
}

/** AUTO-FOLLOW (R-SPECTATE-DIRECTOR-01): on each listing, the director's game (held 30 s); switch when it is another. */
function useAutoFollow(on: boolean): void {
  const autoFollow = useSpectatorPrefs((s) => s.autoFollow);
  const director = useSpectatorPrefs((s) => s.director);
  const rows = useLiveRoom((s) => s.rows);
  const held = useRef<Featured | null>(null);
  useEffect(() => {
    if (!on || !autoFollow || !rows) { held.current = null; return; }
    const watchedId = useLiveWatch.getState().game?.game_id ?? null;
    held.current = pickDirected(rows, director, held.current, Date.now(), (r) => r.spectators >= CAP && r.game_id !== watchedId);
    const target = autoFollowTarget(true, held.current, watchedId);
    const row = target ? rows.find((r) => r.game_id === target) : undefined;
    if (row && !useLiveSwitch.getState().to) void switchLiveGame(row);
  }, [on, autoFollow, director, rows]);
}

/** The rail: who I watch, then every live game. */
function TheaterRail(): JSX.Element {
  const room = useLiveRoom();
  const watched = useLiveWatch((s) => s.game);
  const friends = useFriends((s) => s.list?.friends);
  const showOpp = useShowOpponentCosmetics();
  const autoFollow = useSpectatorPrefs((s) => s.autoFollow);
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
    // Screen px to the rail's own layout px.
    setPeek({ row: r, top: Math.max(8, (t.top - (rail?.top ?? 0)) / stageBaseScale()) });
  }, []);

  // THE KEYS (shown on the rail while the pointer is on it): Tab hides / shows, Q / E step through the tab, 1 to 9 jump.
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

  return (
    <aside ref={railRef} className="lvt-rail" aria-label="Live games">
      {me && <WatchingHead r={me} showOpp={showOpp} />}
      <div className="lvt-railhead">
        <span className="lvt-live"><i aria-hidden="true" />Live · {total}</span>
        <button type="button" role="switch" aria-checked={autoFollow} aria-label="Auto-follow (Settings > Social > Auto-director)"
          className={`lvt-auto${autoFollow ? ' on' : ''}`} onClick={() => { sfx.tick(); setSpectatorPrefs({ autoFollow: !autoFollow }); }}>
          <i aria-hidden="true"><b /></i>Auto
        </button>
      </div>
      <div className="lvt-tabs" role="tablist" aria-label="Live games">
        {RAIL_TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`lvt-tab${tab === t.id ? ' on' : ''}`} onClick={() => pickTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div className="lvt-tiles" role="list" onMouseLeave={() => setPeek(null)}>
        {order.length === 0 && (
          <div className="lvt-empty">{room.rows === null ? 'Finding live games' : tab === 'friends' ? 'No friends live' : 'No live games'}</div>
        )}
        {order.map((r, i) => (
          <RailTile key={r.game_id} r={r} n={i < 9 ? i + 1 : null} watching={r.game_id === watched?.game_id} tag={tagOf(r, room.events, room.at)}
            showOpp={showOpp} onGo={go} onHover={hover} />
        ))}
      </div>
      <div className="lvt-keyhint" aria-hidden="true"><NavKeys /> prev / next <kbd>1</kbd>-<kbd>9</kbd> jump <kbd>Tab</kbd> hide</div>
      {peek && <PeekCard r={peek.row} top={peek.top} watching={peek.row.game_id === watched?.game_id} onGo={go} />}
    </aside>
  );
}

/** The Prev / Next keys as bound (Settings > Keybindings; Q and E by default). */
function NavKeys(): JSX.Element {
  const prev = useKeybinds((k) => keyLabel(k.binds.spectatePrev[0]));
  const next = useKeybinds((k) => keyLabel(k.binds.spectateNext[0]));
  return <><kbd>{prev}</kbd><kbd>{next}</kbd></>;
}

/** Who I am watching: one small plate and Leave. */
const WatchingHead = memo(function WatchingHead({ r, showOpp }: { r: LiveGameRow; showOpp: boolean }) {
  const skins = opponentSkins(showOpp, r.cosmetics);
  const stands = useWatchers((s) => s.list.length);
  const watchers = Math.max(r.spectators, stands + 1);
  return (
    <div className="lvt-watching">
      <span className="lvt-port"><LbHeroFrame heroId={r.hero_id} art={heroThumb(heroPortrait(r.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
      <span className="lvt-whotext">
        <b>{liveNameOf(r)}</b>
        <span className="lvt-whomini">
          <RankCrest divisionIndex={r.division_index} size="row" />
          <span aria-label={`${watchers} watching`}><Icon name="eye" />{watchers}</span>
        </span>
      </span>
      <button type="button" className="lvt-leave" onClick={() => { sfx.pulse(); leaveLiveGame(true); }}>Leave</button>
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
  const kind = watching ? 'watching' : tag;
  const name = liveNameOf(r);
  return (
    <button type="button" role="listitem" className={`lvt-tile${watching ? ' on' : ''}${kind ? ` t-${kind}` : ''}`} aria-current={watching || undefined}
      aria-label={`${watching ? 'Watching' : 'Watch'} ${name}${n ? ` (${n})` : ''}`}
      onClick={() => { if (!watching) onGo(r); }} onMouseEnter={(e) => onHover(r, e.currentTarget)} onFocus={(e) => onHover(r, e.currentTarget)}>
      <span className="lvt-port sm"><LbHeroFrame heroId={r.hero_id} art={heroThumb(heroPortrait(r.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
      <span className="lvt-tilemain">
        <span className="lvt-tilename"><b>{name}</b><RankCrest divisionIndex={r.division_index} size="row" /></span>
        <span className="lvt-vitals">
          <span className={`lvt-step${r.phase === 'combat' ? ' fight' : ''}`}>{shortStep(r)}</span>
          {h != null && <span className="lvr-hp"><Icon name="heartPill" />{h}</span>}
          {a != null && a > 0 && <span className="lvt-arm"><Icon name="armor" />{a}</span>}
          {t != null && <span className="lvt-dim">T{t}</span>}
        </span>
      </span>
      <span className="lvt-tileside">
        {kind && <span className={`lvr-tag t-${kind} lvt-tag`}><Icon name={EVENT_ICON[kind]} />{EVENT_LABEL[kind]}</span>}
        <span className="lvr-watchers"><Icon name="eye" />{r.spectators}</span>
        {n && <kbd className="lvt-tilekey">{n}</kbd>}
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

/** The hover peek: the game's values at a glance and a big Watch. Beside the rail, level with the tile. */
function PeekCard({ r, top, watching, onGo }: { r: LiveGameRow; top: number; watching: boolean; onGo: (r: LiveGameRow) => void }): JSX.Element {
  const h = healthOf(r);
  const a = armorOf(r);
  const t = tierOf(r);
  const full = r.spectators >= CAP;
  return (
    <div className="lvt-peek" style={{ top }} role="dialog" aria-label={`${liveNameOf(r)}: game preview`}>
      <div className="lvt-peekhead">
        {r.phase === 'combat' ? <span className="lvr-tag t-fight"><Icon name="sword" />Fight</span> : null}
        <b>{liveNameOf(r)}</b>
        <RankCrest divisionIndex={r.division_index} size="row" />
      </div>
      <div className="lvt-peekhero">{getHero(r.hero_id)?.name ?? ''}</div>
      <div className="lvt-vitals lvt-peekvals">
        <span className={`lvt-step${r.phase === 'combat' ? ' fight' : ''}`}>{shortStep(r)}</span>
        {h != null && <span className="lvr-hp"><Icon name="heartPill" />{h}</span>}
        {a != null && a > 0 && <span className="lvt-arm"><Icon name="armor" />{a}</span>}
        {t != null && <span className="lvt-dim">T{t}</span>}
        <span className="lvr-watchers" aria-label={`${r.spectators} watching`}><Icon name="eye" />{r.spectators}</span>
      </div>
      <button type="button" className="lvt-peekgo" disabled={watching || full || r.phase === 'end'} onClick={() => onGo(r)}>
        {watching ? 'Watching' : full ? 'Full' : 'Watch'}
      </button>
    </div>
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
      <span>{shortStep(to)}</span>
    </div>,
    stageHost(),
  );
}
