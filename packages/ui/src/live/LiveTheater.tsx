/**
 * THE THEATER: the spectate screen's frame (owner 2026-12-03, approved mockup "Concept 1 · Theater Rail";
 * R-SPECTATE-THEATER-01, R-SPECTATE-LIVERAIL-01). THE 1:1 VIEW since 2026-12-04 (owner: "i kinda want the view shrinking
 * for spectate to maintain the 1:1 view so that it doesnt jumble the way the game looks. whether that means a bar up top
 * that shows info or somethin else", then "put the bar back at the bottom though"; R-SPECTATE-THEATER-03): while a live game is watched (desktop and tablet; a phone
 * keeps the plain watch screen) the game keeps EXACTLY its own layout, drawn smaller and anchored at the window's
 * top-left (stage.ts `setStageTheater`), and an L-shaped frame fills the rest:
 *
 *   THE BAR    across the bottom (the band the smaller game frees): who I watch. Portrait, name, crest; round and phase,
 *              Health, Armor, tier, the place only in a Final 2; watchers and Leave. Plain data.
 *   THE RAIL   at the right, full height: LIVE · N with the Auto (auto-director) switch; the HOTTEST / FRIENDS / RANKED /
 *              DUOS tabs; a compact tile per game. Hover a tile for its peek card; click it to switch. The keys (Q / E
 *              prev / next, 1 to 9 jump, Tab hide) are shown only while the pointer is on the rail.
 *
 * OPEN / CLOSE (owner 2026-12-04: "make it very smooth and animated so it feels good to open/close it"): ONE glide. The
 * game's scale, the rail's slide in from the right and the bar's slide up from the bottom are transitions of
 * the same duration and easing (liveTheater.css), each linear in the same eased progress, so the three stay flush at
 * every frame; a re-toggle mid-glide reverses from where it is. Transform / opacity only; nothing is read per frame.
 *
 * OUTSIDE THE STAGE: the frame is portalled to <body> in SCREEN px (the stage is the thing that shrinks), so its slide is
 * exact and its sizes never pass through the game's scale.
 * AUTO-FOLLOW follows the auto-director (R-SPECTATE-DIRECTOR-01, `pickDirected`): the viewer's focuses from Settings,
 * the hottest game when none is chosen, held 30 s so it never flickers.
 * TRAFFIC: tiles read the shared live listing only (R-LIVE-ROOM-POLL-01); only the watched game streams.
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
import { clearStageTheater, onStageChange, setStageTheater } from '../stage';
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
import { armorOf, EVENT_ICON, EVENT_LABEL, final2Place, healthOf, shortStep, tierOf } from './liveRoomText';
import { liveGameStatusOf, liveNameOf } from './liveTargets';
import { gameSoFar, type FightPip } from './gameSoFar';
import { leaveLiveGame, useLiveWatch } from './liveWatch';
import { switchLiveGame, useLiveSwitch } from './liveSwitch';
import { autoFollowTarget, barPipsFit, gameAtKey, RAIL_TABS, railRows, stepGame, theaterFrame, type RailTab } from './liveTheaterLogic';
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
  useEffect(() => (on ? onStageChange(() => {
    setWin((w) => { const n = windowPx(); return n.w === w.w && n.h === w.h ? w : n; });
  }) : undefined), [on]);
  const frame = useMemo(() => theaterFrame(win.w, win.h), [win]);
  // The game's scale: one write per change (open, close, resize), eased by CSS.
  useLayoutEffect(() => {
    if (!on) { clearStageTheater(); return; }
    setStageTheater(railOpen ? frame.k : 1);
  }, [on, railOpen, frame.k]);
  useEffect(() => () => clearStageTheater(), []);
  useAutoFollow(on);
  if (!on || typeof document === 'undefined') return <LiveSwitchVeil />;
  // The frame's sizes, screen px: the rail's width and the bar's height are the open frame's, whether open or shut.
  const style = { '--lvt-rail': `${frame.rail}px`, '--lvt-band': `${frame.band}px`, '--lvt-u': `${frame.u}px`, '--lvt-wh': `${win.h}px` } as CSSProperties;
  return (
    <>
      {createPortal(
        <div className={`lvt${railOpen ? ' open' : ' shut'}`} style={style}>
          <TheaterBar pips={barPipsFit(win.w, frame)} />
          <TheaterRail />
          <button type="button" className="lvt-handle" aria-label="Show the Live Games rail (Tab)" aria-expanded={railOpen}
            onClick={() => { sfx.tick(); setSpectatorPrefs({ railOpen: true }); }} tabIndex={railOpen ? -1 : 0}>
            <Icon name="eye" /><span>Live</span>
          </button>
        </div>,
        document.body,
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
    const t = el.getBoundingClientRect(); // once per hover, never per frame (the rail is in screen px, outside the stage)
    setPeek({ row: r, top: Math.max(8, t.top - (rail?.top ?? 0)) });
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

/** THE BAR: who I am watching, across the bottom band. The watched game's freshest listing (its own row, else the socket's). */
function TheaterBar({ pips }: { pips: number }): JSX.Element {
  const watched = useLiveWatch((s) => s.game);
  const rows = useLiveRoom((s) => s.rows);
  const showOpp = useShowOpponentCosmetics();
  const me = (watched && rows?.find((r) => r.game_id === watched.game_id)) ?? watched;
  return <header className="lvt-bar" aria-label="Watching">{me && <WatchingHead r={me} showOpp={showOpp} pips={pips} />}</header>;
}

/** Who I am watching: the hero's art, name and crest; the game's values; watchers and Leave. Plain data, no labels. */
const WatchingHead = memo(function WatchingHead({ r, showOpp, pips }: { r: LiveGameRow; showOpp: boolean; pips: number }) {
  const skins = opponentSkins(showOpp, r.cosmetics);
  const stands = useWatchers((s) => s.list.length);
  const watchers = Math.max(r.spectators, stands + 1);
  const place = final2Place(r);
  return (
    <div className="lvt-barin">
      {/* The hero's art: a strip at the bar's left edge the bar's full height, fading into the bar; the text starts after it. */}
      <img className="lvt-barart" src={heroPortrait(r.hero_id, skins)} alt="" draggable={false} decoding="sync" />
      <span className="lvt-barid">
        <span className="lvt-barwho">
          <span className="lvt-barname"><b>{liveNameOf(r)}</b><RankCrest divisionIndex={r.division_index} size="row" /></span>
          <span className={`lvt-step${r.phase === 'combat' ? ' fight' : ''}`}>{shortStep(r)}</span>
          <RunVitals place={place} />
        </span>
      </span>
      <GameSoFarPanel apm={liveGameStatusOf(r).apm ?? null} pips={pips} />
      <span className="lvt-barend">
        <span className="lvt-eyes" aria-label={`${watchers} watching`}><Icon name="eye" />{watchers}</span>
        <button type="button" className="lvt-leave" onClick={() => { sfx.pulse(); leaveLiveGame(true); }}>Leave</button>
      </span>
    </div>
  );
});

/** Health, Armor and Tier, from the watched run itself (live with every frame), and the place in a Final 2. */
const RunVitals = memo(function RunVitals({ place }: { place: string | null }) {
  const h = useGame((s) => s.run.resolve);
  const a = useGame((s) => s.run.armor);
  const t = useGame((s) => s.run.tier);
  return (
    <span className="lvt-barvals">
      <span className="lvt-val v-hp" aria-label={`${h} Health`}><Icon name="heartPill" /><Pop v={String(h)} /></span>
      {a > 0 && <span className="lvt-val v-arm" aria-label={`${a} Armor`}><Icon name="armor" /><Pop v={String(a)} /></span>}
      <span className="lvt-val v-tier" aria-label={`Tier ${t}`}>T<Pop v={String(t)} /></span>
      {place && <span className="lvr-tag t-final2 lvt-place"><Icon name={EVENT_ICON.final2} />{place}</span>}
    </span>
  );
});

/** A value that pops once when it changes (transform / opacity, one-shot). Not on first show. */
const Pop = memo(function Pop({ v }: { v: string }) {
  const shown = useRef(false);
  useEffect(() => { shown.current = true; }, []);
  return <b key={v} className={shown.current ? 'lvt-bump' : undefined}>{v}</b>;
});

/**
 * THE GAME SO FAR (R-SPECTATE-GAMESOFAR-01): the fight history strip (one pip per round fought, the round being played
 * pulsing), the record and streak, and the stat tiles. Every number is the watched run's own (`gameSoFar`), derived once
 * per change of the fields it reads (the spectator keeps an unchanged field's reference), never per frame.
 */
const GameSoFarPanel = memo(function GameSoFarPanel({ apm, pips }: { apm: number | null; pips: number }) {
  const lobby = useGame((s) => s.run.lobby);
  const history = useGame((s) => s.run.history);
  const goldSpent = useGame((s) => s.run.goldSpent);
  const triplesMade = useGame((s) => s.run.triplesMade);
  const tally = useGame((s) => s.run.tally);
  const wave = useGame((s) => s.run.wave);
  const phase = useGame((s) => s.run.phase);
  const g = useMemo(() => gameSoFar({ lobby, history, goldSpent, triplesMade, tally }), [lobby, history, goldSpent, triplesMade, tally]);
  const last = g.fights[g.fights.length - 1];
  const now = (phase === 'recruit' || phase === 'combat') && (!last || last.round < wave) ? wave : null;
  // The newest that fit (the round being played counts as one), oldest at the left.
  const shown = g.fights.slice(Math.max(0, g.fights.length - (pips - (now != null ? 1 : 0))));
  return (
    <>
      <span className="lvt-fights">
        <span className="lvt-pips" role="list" aria-label="Fights">
          {shown.map((f) => <FightPipView key={f.round} f={f} />)}
          {now != null && <span role="listitem" className={`lvt-pip now${phase === 'combat' ? ' fighting' : ''}`} aria-label={`Round ${now}, ${phase === 'combat' ? 'fighting' : 'in the Shop'}`}><i>R{now}</i><b>{phase === 'combat' ? <Icon name="sword" /> : <Icon name="house" />}</b></span>}
        </span>
        <span className="lvt-record">
          <span className="lvt-wlt" aria-label={`${g.w} wins, ${g.l} losses, ${g.t} ties`}>
            <span className="w"><Pop v={String(g.w)} />W</span><span className="l"><Pop v={String(g.l)} />L</span><span className="t"><Pop v={String(g.t)} />T</span>
          </span>
          {g.streak && <span className={`lvt-streak ${g.streak.kind}`}>{g.streak.kind === 'win' ? 'Won' : 'Lost'} <Pop v={String(g.streak.n)} /> in a row</span>}
        </span>
      </span>
      <span className="lvt-stats" role="list" aria-label="Game so far">
        {apm != null && <Stat icon="timerClock" v={String(apm)} label="APM" />}
        <Stat icon="spend" v={String(g.gold)} label="Gold spent" />
        {g.rolls != null && <Stat icon="refresh" v={String(g.rolls)} label="Refreshes" />}
        {g.bought != null && <Stat icon="house" v={`${g.bought}/${g.sold ?? 0}`} label="Bought/sold" aria={`${g.bought} bought, ${g.sold ?? 0} sold`} />}
        {g.dealt != null && <Stat icon="sword" v={String(g.dealt)} label="Damage dealt" />}
        {g.taken != null && <Stat icon="heart" v={String(g.taken)} label="Damage taken" />}
        <Stat icon="star" v={String(g.triples)} label="Triples" />
        {g.tierUp && <Stat icon="up" v={`T${g.tierUp.tier}`} label={`on round ${g.tierUp.round}`} aria={`Tier ${g.tierUp.tier} on round ${g.tierUp.round}`} />}
      </span>
    </>
  );
});

const OUTCOME_WORD = { win: 'won', lose: 'lost', draw: 'tied' } as const;
/** One fought round: its colour is the result, its number the damage dealt (a win) or taken (a loss). */
const FightPipView = memo(function FightPipView({ f }: { f: FightPip }) {
  const n = f.outcome === 'win' ? f.dealt : f.outcome === 'lose' ? f.taken : 0;
  const text = n == null ? (f.outcome === 'win' ? 'W' : f.outcome === 'lose' ? 'L' : 'T') : f.outcome === 'win' ? `+${n}` : f.outcome === 'lose' ? `-${n}` : '0';
  const dmg = f.dealt != null ? `, dealt ${f.dealt}, took ${f.taken ?? 0}` : '';
  return <span role="listitem" className={`lvt-pip ${f.outcome}`} aria-label={`Round ${f.round}: ${OUTCOME_WORD[f.outcome]}${dmg}`}><i>R{f.round}</i><b>{text}</b></span>;
});

const Stat = memo(function Stat({ icon, v, label, aria }: { icon: string; v: string; label: string; aria?: string }) {
  return (
    <span role="listitem" className="lvt-stat" aria-label={aria ?? `${label}: ${v}`}>
      <Icon name={icon} />
      <span className="lvt-statv"><Pop v={v} /><small>{label}</small></span>
    </span>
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
      <img className="lvt-tileart" src={heroPortrait(r.hero_id, skins)} alt="" draggable={false} decoding="sync" />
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
  const u = { '--lvt-u': `${theaterFrame(windowPx().w, windowPx().h).u}px` } as CSSProperties;
  return createPortal(
    <div className="lvt-veil" style={u} role="status" aria-live="polite">
      <span className="lvt-port big"><LbHeroFrame heroId={to.hero_id} art={heroThumb(heroPortrait(to.hero_id, skins))} frameId={frameIdOf(skins)} /></span>
      <small>Now watching</small>
      <b>{liveNameOf(to)}</b>
      <span>{shortStep(to)}</span>
    </div>,
    document.body,
  );
}
