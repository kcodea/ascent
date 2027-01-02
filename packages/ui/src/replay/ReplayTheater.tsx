/**
 * THE REPLAY SCREEN (owner 2027-01-02: "improve the replay ui so that it fits better with the spectate ui", "a full ui
 * redesign for replays and significant utility improvements"; R-REPLAY-THEATER-01, R-REPLAY-SCRUB-01, R-REPLAY-TOOLS-01).
 * The spectate screen's own frame (live/LiveTheater.tsx, live/liveTheater.css): the game keeps its exact layout, drawn
 * smaller at the window's top right, and nothing of the replay covers it.
 *
 *   THE ROUNDS   at the left: one tile a round, who it was against, what came of it, its big moments. The tile opens the
 *                round's Shop, its right end the fight. Everything / Fights / Shops picks what plays.
 *   THE BAR      across the bottom: whose game it is, the WHOLE GAME as a strip of rounds, THIS ROUND as a large bar
 *                (its Shop, then its fight, both to scale), and the controls.
 *
 * Tab hides and shows it, with the spectate screen's glide. A phone keeps the game at full size: the bar comes up over it.
 * PERF: one rAF loop while the frame is open writes transforms only. React redraws on a round, a phase or a seek, never
 * per frame; the boxes are measured once per press or hover.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { getHero, type CombatFrame, type RoundMark, type RoundStat, type ShopFrame } from '@game/sim';
import { Icon } from '../Icon';
import { artFor } from '../art';
import { replayBeats, replayOrder } from '../choreo/replayOrder';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';
import { isPhone } from '../deviceClass';
import { matchesAction } from '../keybinds/keybinds';
import { ordinal } from '../rank/rankFormat';
import { theaterFrame } from '../live/liveTheaterLogic';
import { sfx } from '../sfx';
import { heroPortrait, opponentSkins } from '../skins/skins';
import { clearStageTheater, onStageChange, setStageTheater } from '../stage';
import { useGame } from '../store';
import { computeFrame } from '../useCombatReplay';
import { REPLAY_SPEEDS } from './replayRate';
import { setReplayFrameOpen, useReplayFrame } from './replayPrefs';
import {
  beginReplayScrub, endReplay, endReplayScrub, pauseReplay, replayFrame, replayPlayheadMs, replayResult, replayRoundInfo, replayRoundMarks,
  replayRoundStats, replayTimeline, resumeReplay, seekReplayPhase, seekReplayTo, setReplayCursor, setReplayShow, setReplaySkipWaits, setReplaySounds,
  setReplaySpeed, stepReplay, stepReplayMoment, stepReplayRound, type ReplayShow, type RoundInfo,
} from './replayPlayer';
import { beatAtMs, clockText, FIGHT_LEAD_MS, roundAt, segAt, type KeyMoment, type MomentKind, type ReplayTimeline, type TimelineRound } from './replayTimeline';
import { statsByWave } from './roundDrawer';
import { actionText, actionWeight } from './replayText';
import '../live/liveRoom.css';
import '../live/liveTheater.css';
import './replayTheater.css';

const windowPx = (): { w: number; h: number } => ({ w: window.innerWidth, h: window.innerHeight });
const MOMENT_ICON: Record<MomentKind, string> = { tier: 'up', triple: 'star', rune: 'engrave', ancient: 'rise', loss: 'heart' };
const MOMENT_WORD: Record<Exclude<MomentKind, 'loss'>, string> = { tier: 'Tier up', triple: 'Triple', rune: 'Rune', ancient: 'Ancient' };
const SHOWS: readonly { id: ReplayShow; label: string }[] = [{ id: 'all', label: 'Everything' }, { id: 'fights', label: 'Fights' }, { id: 'shops', label: 'Shops' }];
/** A dragged handle follows the pointer at once, and so does the preview. The GAME follows as the hand allows: inside one
 *  fight at most this often, and across frames (a whole new Shop to draw) once the hand rests, or every so often. */
const SCRUB_MS = 90, SCRUB_REST_MS = 70, SCRUB_LONGEST_MS = 450;

export function ReplayTheater(): JSX.Element | null {
  const on = useGame((s) => s.replaySession !== null);
  return on && typeof document !== 'undefined' ? <Theater /> : null;
}

function Theater(): JSX.Element {
  const phone = isPhone();
  const openPref = useReplayFrame((s) => s.open);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const open = phone ? phoneOpen : openPref;
  const setOpen = useCallback((v: boolean): void => { sfx.tick(); if (phone) setPhoneOpen(v); else setReplayFrameOpen(v); }, [phone]);
  const [win, setWin] = useState(windowPx);
  useEffect(() => onStageChange(() => setWin((w) => { const n = windowPx(); return n.w === w.w && n.h === w.h ? w : n; })), []);
  const frame = useMemo(() => theaterFrame(win.w, win.h), [win]);
  useLayoutEffect(() => { if (!phone) setStageTheater(open ? frame.k : 1); }, [phone, open, frame.k]);
  useEffect(() => () => clearStageTheater(), []);
  useReplayKeys(open, setOpen);
  // A phone lays the page out at its own zoom, so its unit is a share of the window, never a number of pixels.
  const u = phone ? win.h / 440 : frame.u;
  const style = { '--lvt-rail': phone ? '0px' : `${frame.rail}px`, '--lvt-band': phone ? `${Math.round(160 * u)}px` : `${frame.band}px`, '--lvt-u': `${u}px`, '--lvt-wh': `${win.h}px` } as CSSProperties;
  const playing = useGame((s) => s.replaySession?.playing ?? false);
  return createPortal(
    <div className={`lvt rpt${open ? ' open' : ' shut'}${phone ? ' phone' : ''}`} style={style}>
      <Bar open={open} onHide={phone ? () => setOpen(false) : undefined} />
      {!phone && <Rounds />}
      <div className="lvt-handle rpt-handle">
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} tabIndex={open ? -1 : 0} onClick={togglePlay}><PlayGlyph playing={playing} /></button>
        <button type="button" aria-label="Show the replay controls (Tab)" aria-expanded={open} tabIndex={open ? -1 : 0} onClick={() => setOpen(true)}><span>Replay</span></button>
      </div>
    </div>,
    document.body,
  );
}

function togglePlay(): void {
  const s = useGame.getState().replaySession;
  if (!s) return;
  if (s.playing) pauseReplay(); else resumeReplay();
}

/** The keys: Settings > Keybindings > Replays, plus Tab for the frame. */
function useReplayKeys(open: boolean, setOpen: (v: boolean) => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (useGame.getState().gameMenuOpen) return;
      if (e.key === 'Tab') { if (!e.repeat) setOpen(!open); }
      else if (matchesAction('replayPlayPause', e)) { if (!e.repeat) togglePlay(); }
      else if (matchesAction('replayStepBack', e)) stepReplay(-1);
      else if (matchesAction('replayStepForward', e)) stepReplay(1);
      else if (matchesAction('replayRoundPrev', e)) stepReplayRound(-1);
      else if (matchesAction('replayRoundNext', e)) stepReplayRound(1);
      else if (matchesAction('replayMomentPrev', e)) stepReplayMoment(-1);
      else if (matchesAction('replayMomentNext', e)) stepReplayMoment(1);
      else if (matchesAction('replayRoundStart', e)) seekReplayPhase(useGame.getState().replaySession?.round ?? 1, 'shop');
      else if (matchesAction('replayRoundEnd', e)) seekReplayPhase(useGame.getState().replaySession?.round ?? 1, 'combat');
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, setOpen]);
}

const PlayGlyph = ({ playing }: { playing: boolean }): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path fill="currentColor" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" /> : <path fill="currentColor" d="M8 4.8v14.4L19.5 12z" />}</svg>
);
/** Steps and skips: one triangle a step, two a round, a bar a wall. `back` turns it over. */
const SkipGlyph = ({ kind, back }: { kind: 'step' | 'round'; back?: boolean }): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={back ? { transform: 'scaleX(-1)' } : undefined}>
    {kind === 'step' ? <path fill="currentColor" d="M6 6v12l8.5-6zM15.5 6H18v12h-2.5z" /> : <path fill="currentColor" d="M3.5 6v12l7.5-6zM11 6v12l7.5-6zM18.5 6H21v12h-2.5z" />}
  </svg>
);

// ── THE ROUNDS ──────────────────────────────────────────────────────────────────────────────────────────────

const RESULT_WORD = { win: 'Won', loss: 'Lost', draw: 'Tied' } as const;

const RoundTile = memo(function RoundTile({ mark, stat, info, moments, on, showOpp }: {
  mark: RoundMark; stat: RoundStat | undefined; info: RoundInfo | undefined; moments: string; on: 'shop' | 'combat' | null; showOpp: boolean;
}) {
  const fight = mark.combatIndex !== undefined ? replayFrame(mark.combatIndex) as CombatFrame | undefined : undefined;
  const foe = fight?.opponent;
  const foeName = foe ? foe.author || getHero(foe.heroId)?.name || '' : '';
  const n = mark.result === 'win' ? fight?.playerDamageDealt ?? 0 : mark.resolveLost ?? 0;
  const ref = useRef<HTMLDivElement>(null);
  // The round being played stays in view; the list never moves while the pointer is on it.
  useEffect(() => { if (on && !ref.current?.closest('.lvt-rail')?.matches(':hover')) ref.current?.scrollIntoView?.({ block: 'nearest' }); }, [on !== null]);
  const win = info?.winPct ?? null;
  return (
    <div role="listitem" ref={ref} className={`lvt-tile rpt-tile${on ? ` on on-${on}` : ''}`} aria-current={on ? 'step' : undefined}>
      {foe && <img className="lvt-tileart" src={heroPortrait(foe.heroId, opponentSkins(showOpp, null))} alt="" draggable={false} decoding="async" />}
      <button type="button" className="rpt-toshop" disabled={mark.shopIndex === undefined} onClick={() => { sfx.tick(); seekReplayPhase(mark.wave, 'shop'); }}
        aria-label={`Round ${mark.wave}, the Shop`}>
        <span className="rpt-n">{mark.wave}</span>
        <span className="lvt-tilemain">
          <span className="lvt-tilename"><b>{foeName || `Round ${mark.wave}`}</b></span>
          <span className="lvt-vitals">
            {stat && <span className="lvt-dim">T{stat.tierAtStart}</span>}
            {stat && <span className="lvt-step" aria-label={`${stat.goldSpent} Gold spent`}>{stat.goldSpent} Gold</span>}
            {moments && <span className="rpt-marks" aria-label={moments.split(',').map((k) => MOMENT_WORD[k as 'tier']).join(', ')}>{moments.split(',').map((k) => <span key={k} className={`k-${k}`}><Icon name={MOMENT_ICON[k as MomentKind]} /></span>)}</span>}
          </span>
        </span>
      </button>
      <button type="button" className={`rpt-tofight ${mark.result ?? 'none'}`} disabled={mark.combatIndex === undefined} onClick={() => { sfx.tick(); seekReplayPhase(mark.wave, 'combat'); }}
        aria-label={`Round ${mark.wave}, the fight${mark.result ? `: ${RESULT_WORD[mark.result]}${n ? ` by ${n}` : ''}` : ''}${win !== null ? `, ${info?.winApprox ? 'about ' : ''}${win}% to win` : ''}`}>
        <b>{mark.result === undefined ? '' : mark.result === 'draw' ? 'Tie' : mark.result === 'win' ? `+${n}` : `-${n}`}</b>
        <small>{win === null ? <Icon name="sword" /> : `${info?.winApprox ? '~' : ''}${win}%`}</small>
      </button>
    </div>
  );
});

function Rounds(): JSX.Element {
  const round = useGame((s) => (s.replaySession?.ended ? -1 : s.replaySession?.round ?? -1));
  const phase = useGame((s) => s.replaySession?.phase ?? 'shop');
  const show = useGame((s) => s.replaySession?.show ?? 'all');
  const partial = useGame((s) => s.replaySession?.partial);
  const tick = useGame((s) => s.replaySession?.roundInfoTick ?? 0);
  const showOpp = useShowOpponentCosmetics();
  const marks = replayRoundMarks();
  const tl = replayTimeline();
  const stats = useMemo(() => statsByWave(replayRoundStats()), [marks]);
  const info = useMemo(() => new Map(replayRoundInfo().map((i) => [i.wave, i] as const)), [marks, tick]);
  const moments = useMemo(() => {
    const m = new Map<number, string>();
    for (const k of tl?.moments ?? []) if (k.kind !== 'loss') { const had = m.get(k.wave); if (!had?.split(',').includes(k.kind)) m.set(k.wave, had ? `${had},${k.kind}` : k.kind); }
    return m;
  }, [tl]);
  const { placement } = replayResult();
  const w = marks.filter((m) => m.result === 'win').length, l = marks.filter((m) => m.result === 'loss').length, t = marks.filter((m) => m.result === 'draw').length;
  return (
    <aside className="lvt-rail" aria-label="Rounds">
      <div className="lvt-railhead rpt-railhead">
        <span className="lvt-live">{placement ? `${ordinal(placement)} place` : 'Replay'}</span>
        <span className="lvt-wlt" aria-label={`${w} wins, ${l} losses, ${t} ties`}><span className="w"><b>{w}</b>W</span><span className="l"><b>{l}</b>L</span>{t > 0 && <span className="t"><b>{t}</b>T</span>}</span>
      </div>
      {partial && <div className="rpt-partial">Rounds {partial.firstWave} to {partial.lastWave} were recorded</div>}
      <div className="lvt-tabs" role="radiogroup" aria-label="What plays">
        {SHOWS.map((s) => <button key={s.id} type="button" role="radio" aria-checked={show === s.id} className={`lvt-tab${show === s.id ? ' on' : ''}`} onClick={() => { sfx.tick(); setReplayShow(s.id); }}>{s.label}</button>)}
      </div>
      <div className="lvt-tiles" role="list">
        {marks.map((m) => <RoundTile key={m.wave} mark={m} stat={stats.get(m.wave)} info={info.get(m.wave)} moments={moments.get(m.wave) ?? ''} on={m.wave === round ? phase : null} showOpp={showOpp} />)}
      </div>
    </aside>
  );
}

// ── THE BAR ─────────────────────────────────────────────────────────────────────────────────────────────────

/** What the pointer is over: a point of the timeline, and where to stand the preview (screen px). */
interface Peek { at: number; x: number }

function Bar({ open, onHide }: { open: boolean; onHide?: () => void }): JSX.Element {
  const tl = replayTimeline();
  const ended = useGame((s) => s.replaySession?.ended ?? false);
  const [round, setRound] = useState<TimelineRound | undefined>(() => tl?.rounds[0]);
  const [peek, setPeek] = useState<Peek | null>(null);
  /** The dragged spot and the range it may move in; null while nobody drags. */
  const drag = useRef<{ at: number; from: number; to: number; box: DOMRect; last: number; timer: number | null } | null>(null);
  const gameHead = useRef<HTMLDivElement>(null);
  const laneHead = useRef<HTMLDivElement>(null);
  const laneFill = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const roundRef = useRef(round);
  roundRef.current = round;

  // ONE LOOP for both handles and the clock: transforms and, once a second, one text node.
  useEffect(() => {
    if (!tl || !open) return undefined;
    let raf = 0, text = '', lastAt = -1;
    const draw = (): void => {
      raf = requestAnimationFrame(draw);
      const at = drag.current?.at ?? replayPlayheadMs();
      const r = drag.current ? roundRef.current : roundAt(tl, at);
      if (r !== roundRef.current) { roundRef.current = r; lastAt = -1; setRound(r); }
      if (at === lastAt || !r) return;
      lastAt = at;
      if (gameHead.current) gameHead.current.style.transform = `translateX(${(at / tl.total) * 100}%)`;
      const p = Math.max(0, Math.min(1, (at - r.start) / (r.end - r.start)));
      if (laneHead.current) laneHead.current.style.transform = `translateX(${p * 100}%)`;
      if (laneFill.current) laneFill.current.style.transform = `scaleX(${p})`;
      const next = clockText(at - r.start);
      if (next !== text && time.current) { text = next; time.current.textContent = next; }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [tl, open]);

  const endDrag = useCallback((): void => {
    const d = drag.current;
    if (!d) return;
    if (d.timer !== null) window.clearTimeout(d.timer);
    seekReplayTo(d.at);
    drag.current = null;
    endReplayScrub();
  }, []);
  useEffect(() => endDrag, [endDrag]); // the replay left mid-drag

  /** Handlers for one track: press anywhere on it, drag, let go. The whole-game strip drags across every round. */
  const track = (from: number, to: number, whole: boolean): { [k: string]: (e: RPointerEvent<HTMLDivElement>) => void } => {
    const atOf = (e: { clientX: number }, box: DOMRect): number => from + Math.max(0, Math.min(0.9999, (e.clientX - box.left) / box.width)) * (to - from);
    const go = (at: number): void => {
      const d = drag.current!;
      d.at = at;
      if (whole && tl) { const r = roundAt(tl, at); if (r !== roundRef.current) { roundRef.current = r; setRound(r); } }
      const now = performance.now(), cheap = !!tl && segAt(tl, at)?.index === useGame.getState().replaySession?.index;
      const wait = Math.max(0, cheap ? SCRUB_MS - (now - d.last) : Math.min(SCRUB_REST_MS, SCRUB_LONGEST_MS - (now - d.last)));
      if (d.timer !== null) window.clearTimeout(d.timer);
      d.timer = window.setTimeout(() => { const n = drag.current; if (n) { n.timer = null; seekReplayTo(n.at); n.last = performance.now(); } }, wait);
    };
    return {
      onPointerDown: (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const box = e.currentTarget.getBoundingClientRect();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* unsupported */ }
        beginReplayScrub();
        drag.current = { at: 0, from, to, box, last: performance.now() - SCRUB_MS, timer: null };
        go(atOf(e, box));
        setPeek({ at: drag.current.at, x: e.clientX });
      },
      onPointerMove: (e) => {
        const d = drag.current;
        const box = d?.box ?? e.currentTarget.getBoundingClientRect();
        const at = atOf(e, box);
        if (d) go(at);
        setPeek({ at, x: e.clientX });
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onPointerLeave: () => { if (!drag.current) setPeek(null); },
      onLostPointerCapture: () => { endDrag(); },
    };
  };

  if (!tl || !round) return <header className="lvt-bar" />;
  const split = round.fightStart !== undefined ? (round.fightStart - round.start) / (round.end - round.start) : 1;
  return (
    <header className="lvt-bar rpt-bar" aria-label="Replay controls">
      <div className="lvt-barin">
        <Who />
        <div className="rpt-main">
          <div className="rpt-track rpt-game" role="slider" tabIndex={-1} aria-label="The whole game" aria-valuemin={1} aria-valuemax={tl.rounds.length} aria-valuenow={round.wave} aria-valuetext={`Round ${round.wave}`} {...track(0, tl.total, true)}>
            <GameStrip tl={tl} now={round.wave} />
            <div className="rpt-head thin" ref={gameHead}><i /></div>
          </div>
          <div className="rpt-lanerow">
            <span className="rpt-time" ref={time} aria-label="Time in this round">0:00</span>
            <div className="rpt-track rpt-lane" role="slider" tabIndex={0} aria-label={`Round ${round.wave}`} aria-valuemin={0} aria-valuemax={Math.round((round.end - round.start) / 1000)} aria-valuenow={0} {...track(round.start, round.end, false)}>
              <span className="rpt-part shop" style={{ width: `${split * 100}%` }}><b>{split > 0.12 && 'Shop'}</b></span>
              {split < 1 && <span className={`rpt-part fight ${round.result ?? ''}`} style={{ left: `${split * 100}%` }}><b>{1 - split > 0.12 && 'Fight'}</b></span>}
              <div className="rpt-fill" ref={laneFill} />
              <LaneMarks tl={tl} round={round} />
              <div className="rpt-head" ref={laneHead}><i /></div>
            </div>
            <span className="rpt-time end">{clockText(round.end - round.start)}</span>
          </div>
          <Controls round={round} ended={ended} onHide={onHide} />
        </div>
      </div>
      {peek && <PeekCard peek={peek} tl={tl} />}
    </header>
  );
}

/** Whose game: the spectate bar's own head. */
function Who(): JSX.Element {
  const name = useGame((s) => s.replaySession?.authorName);
  const step = useGame((s) => (s.replaySession?.ended ? 'Game over' : `Round ${s.replaySession?.round ?? 1}, ${s.replaySession?.phase === 'combat' ? 'fighting' : 'Shop phase'}`));
  const fighting = useGame((s) => s.replaySession?.phase === 'combat');
  const heroId = useGame((s) => s.run.heroId);
  const skins = useGame((s) => s.run.cosmetics ?? null);
  const showOpp = useShowOpponentCosmetics();
  const h = useGame((s) => s.run.resolve), a = useGame((s) => s.run.armor), t = useGame((s) => s.run.tier);
  return (
    <>
      <img className="lvt-barart" src={heroPortrait(heroId, opponentSkins(showOpp, skins))} alt="" draggable={false} decoding="async" />
      <span className="lvt-barid">
        <span className="lvt-barwho">
          <span className="lvt-barname"><b>{name || getHero(heroId)?.name}</b></span>
          <span className={`lvt-step${fighting ? ' fight' : ''}`}>{step}</span>
          <span className="lvt-barvals">
            <span className="lvt-val v-hp" aria-label={`${h} Health`}><Icon name="heartPill" /><b>{h}</b></span>
            {a > 0 && <span className="lvt-val v-arm" aria-label={`${a} Armor`}><Icon name="armor" /><b>{a}</b></span>}
            <span className="lvt-val v-tier" aria-label={`Tier ${t}`}>T<b>{t}</b></span>
          </span>
        </span>
      </span>
    </>
  );
}

const pct = (v: number): string => `${Math.round(v * 1e4) / 100}%`;

const GameStrip = memo(function GameStrip({ tl, now }: { tl: ReplayTimeline; now: number }) {
  return (
    <>
      {tl.rounds.map((r) => {
        const len = r.end - r.start;
        const cut = r.fightStart !== undefined ? (r.fightStart - r.start) / len : 1;
        return (
          <span key={r.wave} className={`rpt-round ${r.result ?? ''}${r.wave === now ? ' now' : ''}`} style={{ left: pct(r.start / tl.total), width: pct(len / tl.total), '--cut': pct(cut) } as CSSProperties}>
            {len / tl.total > 0.02 && <b>{r.wave}</b>}
          </span>
        );
      })}
    </>
  );
});

const LaneMarks = memo(function LaneMarks({ tl, round }: { tl: ReplayTimeline; round: TimelineRound }) {
  const len = round.end - round.start;
  const big = new Map<number, KeyMoment>();
  for (const m of tl.moments) if (m.wave === round.wave && m.kind !== 'loss') big.set(m.index, m);
  return (
    <>
      {tl.segs.filter((s) => s.wave === round.wave).map((s) => {
        if (s.fight) return s.fight.deaths.map((d, k) => <i key={`${s.index}.${k}`} className={`rpt-death ${d.side}`} style={{ left: pct((s.start + FIGHT_LEAD_MS + d.atMs - round.start) / len) }} />);
        const f = replayFrame(s.index) as ShopFrame;
        if (f.cause === 'turnStart') return null;
        const m = big.get(s.index);
        const left = pct((s.start - round.start) / len);
        return m ? <span key={s.index} className={`rpt-pin k-${m.kind}`} style={{ left }}><Icon name={MOMENT_ICON[m.kind]} /></span>
          : <i key={s.index} className={`rpt-act ${actionWeight(f.cause as string)}`} style={{ left }} />;
      })}
    </>
  );
});

const Btn = ({ label, onClick, children, cls = '', pressed }: { label: string; onClick: () => void; children: React.ReactNode; cls?: string; pressed?: boolean }): JSX.Element => (
  <button type="button" className={`rpt-btn gtip ${cls}`} data-tip={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>{children}</button>
);

function Controls({ round, ended, onHide }: { round: TimelineRound; ended: boolean; onHide?: () => void }): JSX.Element {
  const playing = useGame((s) => s.replaySession?.playing ?? false);
  const speed = useGame((s) => s.replaySession?.speed ?? 1);
  const skipWaits = useGame((s) => s.replaySession?.skipWaits ?? false);
  const sounds = useGame((s) => s.replaySession?.sounds !== false);
  const hand = useGame((s) => (s.replaySession?.hasCursorTrail || s.replaySession?.hasStream ? s.replaySession.cursor !== false : null));
  const index = useGame((s) => s.replaySession?.index ?? 0);
  const line = ended ? 'End of the recording' : lineAt(Math.min(index, (replayTimeline()?.segs.length ?? 1) - 1));
  return (
    <div className="rpt-controls">
      <span className="rpt-group">
        <Btn label="Last round" onClick={() => stepReplayRound(-1)}><SkipGlyph kind="round" back /></Btn>
        <Btn label="Step back" onClick={() => stepReplay(-1)}><SkipGlyph kind="step" back /></Btn>
        <button type="button" className="rpt-play" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}><PlayGlyph playing={playing} /></button>
        <Btn label="Step forward" onClick={() => stepReplay(1)}><SkipGlyph kind="step" /></Btn>
        <Btn label="Next round" onClick={() => stepReplayRound(1)}><SkipGlyph kind="round" /></Btn>
        <Btn label="Next big moment" cls="rpt-star" onClick={() => stepReplayMoment(1)}><Icon name="star" /><SkipGlyph kind="step" /></Btn>
      </span>
      <span className="rpt-line" aria-live="off"><b>Round {round.wave}</b>{line && <span>{line}</span>}</span>
      <span className="rpt-speeds" role="radiogroup" aria-label="Speed">
        {REPLAY_SPEEDS.map((v) => <button key={v} type="button" role="radio" aria-checked={v === speed} className={v === speed ? 'on' : undefined} onClick={() => setReplaySpeed(v)}>{v}x</button>)}
      </span>
      <button type="button" role="switch" aria-checked={skipWaits} className={`lvt-auto rpt-waits gtip${skipWaits ? ' on' : ''}`} data-tip="Jump over long waits" onClick={() => { sfx.tick(); setReplaySkipWaits(!skipWaits); }}><i aria-hidden="true"><b /></i>Skip waits</button>
      <span className="rpt-group">
        <Btn label={sounds ? 'Shop sounds on' : 'Shop sounds off'} pressed={sounds} cls={sounds ? '' : 'off'} onClick={() => setReplaySounds(!sounds)}><Icon name={sounds ? 'sound' : 'mute'} /></Btn>
        {hand !== null && <Btn label={hand ? 'Their cursor shown' : 'Their cursor hidden'} pressed={hand} cls={hand ? '' : 'off'} onClick={() => setReplayCursor(!hand)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 3l14 9.2-6.3 1.3L16 20l-2.7 1.2-3.2-6.6L5 19z" /></svg></Btn>}
      </span>
      {onHide && <button type="button" className="lvt-leave" onClick={onHide}>Hide</button>}
      <button type="button" className="lvt-leave" onClick={() => { sfx.pulse(); endReplay(); }}>Leave</button>
    </div>
  );
}

/** The line under the bar: the action on screen, or whose fight it is. */
function lineAt(i: number): string {
  const f = replayFrame(i);
  if (!f) return '';
  if (f.kind === 'combat') return `Against ${f.opponent?.author || getHero(f.opponent?.heroId ?? '')?.name || 'the other board'}`;
  const prev = replayFrame(i - 1);
  return actionText(prev?.kind === 'shop' ? prev.view : null, f);
}

// ── THE PREVIEW ─────────────────────────────────────────────────────────────────────────────────────────────

interface MiniUnit { uid: string; cardId: string; attack: number; health: number; golden?: boolean }
/** The boards at a point of the timeline, straight from the recording: no seek, no simulation. */
function boardsAt(tl: ReplayTimeline, at: number): { wave: number; fight: boolean; line: string; foe?: MiniUnit[]; mine: MiniUnit[]; into: number } | null {
  const seg = segAt(tl, at);
  const f = seg && replayFrame(seg.index);
  if (!seg || !f) return null;
  const into = at - (roundAt(tl, at)?.start ?? 0);
  if (f.kind === 'shop') return { wave: f.wave, fight: false, line: lineAt(seg.index), mine: f.view.board.map((m) => ({ uid: m.uid, cardId: m.cardId, attack: m.attack, health: m.health, golden: m.golden })), into };
  const { beats, order } = fightLog(f);
  const k = Math.min(beats.length, beatAtMs(seg.fight!, Math.max(0, at - seg.start - FIGHT_LEAD_MS)));
  const b = beats[k - 1];
  const live = computeFrame(f.initial, order, b?.end ?? 0, b?.end ?? 0, new Map());
  const pick = (l: typeof live.player): MiniUnit[] => l.filter((x) => x.alive).map((x) => ({ uid: x.uid, cardId: x.cardId, attack: x.attack, health: x.health, golden: x.golden }));
  return { wave: f.wave, fight: true, line: lineAt(seg.index), foe: pick(live.enemy), mine: pick(live.player), into };
}
const fightLogs = new WeakMap<object, { beats: ReturnType<typeof replayBeats>; order: ReturnType<typeof replayOrder> }>();
function fightLog(f: CombatFrame): { beats: ReturnType<typeof replayBeats>; order: ReturnType<typeof replayOrder> } {
  let l = fightLogs.get(f);
  if (!l) fightLogs.set(f, l = { beats: replayBeats(f.events), order: replayOrder(f.events) });
  return l;
}

const MiniRow = memo(function MiniRow({ units, sig: _sig }: { units: MiniUnit[]; sig: string }) {
  return (
    <span className="rpt-minis">
      {units.map((m) => <span key={m.uid} className={`rpt-mini${m.golden ? ' gold' : ''}`}><img src={artFor(m.cardId, m.uid)} alt="" draggable={false} decoding="async" /><b>{m.attack}</b><b className="r">{m.health}</b></span>)}
      {units.length === 0 && <em>Empty board</em>}
    </span>
  );
}, (a, b) => a.sig === b.sig);
const sigOf = (l: MiniUnit[]): string => l.map((m) => `${m.uid}.${m.attack}.${m.health}`).join();

function PeekCard({ peek, tl }: { peek: Peek; tl: ReplayTimeline }): JSX.Element | null {
  const b = useMemo(() => { try { return boardsAt(tl, peek.at); } catch { return null; } }, [tl, peek.at]);
  if (!b) return null;
  return (
    <div className="rpt-peek" style={{ '--x': `${peek.x}px` } as CSSProperties} aria-hidden="true">
      <span className="rpt-peekhead"><b>Round {b.wave}</b><span>{b.line}</span><i>{clockText(b.into)}</i></span>
      {b.foe && <MiniRow units={b.foe} sig={sigOf(b.foe)} />}
      <MiniRow units={b.mine} sig={sigOf(b.mine)} />
    </div>
  );
}
