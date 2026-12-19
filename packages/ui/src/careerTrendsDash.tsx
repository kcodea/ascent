/**
 * THE TRENDS DASHBOARD (owner 2026-12-01: "make this trends screen a AAA experience. it is very weak right now").
 *
 * The party home's Career Trends tab. It replaces five equal tiles (an overplotted placement chart, a noisy Top 4 line, an
 * APM scatter and a hole in the grid) with one page that tells the story of the window, top to bottom:
 *   1. the headline numbers, each with its change against the window before (MMR, average place, Top 4, firsts, games, APM);
 *   2. the rating as the hero chart (rank zones, medal milestones, the peak) beside the placement distribution, 1st to 8th;
 *   3. highlights: best hero, best tribe, the Top 4 streak, the most played hero;
 *   4. the recent games strip (click one to open it in Match History);
 *   5. form (the Top 4 rate, smoothed) and activity (games per day).
 * The charts are the existing hover engine (careerTrends.tsx: crosshair, styled tip, click to pin the board and runes),
 * drawn at their own size. Everything is static SVG; the only motion is one entrance (opacity / transform) and the numbers
 * counting up once, both skipped under reduced motion.
 */
import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { getHero } from '@game/sim';
import type { Tribe } from '@game/core';
import { isPhone } from './deviceClass';
import { BigChart, gamesGeo, mmrGeo, top4Geo, trendRuns, type Dims } from './careerTrends';
import { apmOf, ordinalOf, playedOnText, TRIBE_LABEL, type CareerRun, type TrendWindow } from './careerData';
import { POINTS_PER_DIVISION, rankLabel } from './rank/types';
import { TribeMedal, hasTribeMedal } from './menuIcons';
import { PhButton, PhEmpty } from './partyHome/kit';

const DAY = 86_400_000;
/** The hero chart and the two small charts, in viewBox units sized to how they are drawn (text stays its designed size). */
export const HERO_D: Dims = { W: 760, H: 300, L: 8, R: 98, T: 24, B: 26 };
export const SMALL_D: Dims = { W: 660, H: 230, L: 6, R: 74, T: 18, B: 26 };
/** A phone draws the charts at about half the width: a smaller drawing, so their words keep a readable size (R-PHONE-MENUS-05). */
export const PHONE_HERO_D: Dims = { W: 410, H: 205, L: 6, R: 98, T: 22, B: 24 };
export const PHONE_SMALL_D: Dims = { W: 330, H: 130, L: 4, R: 52, T: 16, B: 24 };
const RECENT = 10;

interface Group { id: string; games: number; avg: number; top4: number }
export interface TrendsSummary {
  games: number; prevGames: number | null;
  mmrNow: number | null; mmrChange: number | null; prevMmrChange: number | null;
  avg: number | null; prevAvg: number | null;
  top4: number | null; prevTop4: number | null;
  firsts: number; prevFirsts: number | null;
  apm: number | null; prevApm: number | null;
  /** Placements 1st to 8th, counts. */
  dist: number[];
  bestHero: Group | null; mostPlayed: Group | null; bestTribe: (Group & { id: Tribe }) | null;
  streakNow: number; streakBest: number;
  /** Newest first. */
  recent: CareerRun[];
}

const mean = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function groupsOf<K extends string>(runs: readonly CareerRun[], key: (r: CareerRun) => K | null): Group[] {
  const m = new Map<K, number[]>();
  for (const r of runs) {
    const k = key(r);
    if (k === null || r.placement === null) continue;
    (m.get(k) ?? m.set(k, []).get(k)!).push(r.placement);
  }
  return [...m].map(([id, ps]) => ({ id, games: ps.length, avg: mean(ps)!, top4: Math.round((ps.filter((p) => p <= 4).length / ps.length) * 100) }));
}

/** Everything the dashboard prints for one window, and the same for the window before it. Pure. */
export function trendsSummary(runs: readonly CareerRun[], window_: TrendWindow, nowMs: number): TrendsSummary {
  const dated = runs.filter((r) => Number.isFinite(r.atMs) && r.atMs <= nowMs + 60_000).slice().sort((a, b) => a.atMs - b.atMs);
  const since = window_ === 'all' ? -Infinity : nowMs - window_ * DAY;
  const cur = dated.filter((r) => r.atMs >= since);
  const prev = window_ === 'all' ? null : dated.filter((r) => r.atMs >= since - window_ * DAY && r.atMs < since);
  const fig = (rs: readonly CareerRun[]) => {
    const places = rs.map((r) => r.placement).filter((p): p is number => p !== null);
    const deltas = rs.map((r) => r.ratingDelta).filter((d): d is number => d !== null);
    const apms = rs.map((r) => apmOf(r)).filter((a): a is number => a !== null);
    return {
      avg: mean(places), top4: places.length ? (places.filter((p) => p <= 4).length / places.length) * 100 : null,
      firsts: places.filter((p) => p === 1).length, change: deltas.length ? deltas.reduce((a, b) => a + b, 0) : null, apm: mean(apms),
    };
  };
  const c = fig(cur);
  const p = prev && prev.length ? fig(prev) : null;
  const dist = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const r of cur) if (r.placement !== null && r.placement >= 1 && r.placement <= 8) dist[r.placement - 1]!++;
  // A hero or tribe needs a few games before it can be the best: 3 in a busy window, 2 in a quiet one.
  const minGames = cur.length >= 20 ? 3 : 2;
  const heroes = groupsOf(cur, (r) => r.heroId || null);
  const eligible = heroes.filter((g) => g.games >= minGames);
  const bestHero = eligible.slice().sort((a, b) => a.avg - b.avg || b.games - a.games)[0] ?? null;
  const mostPlayed = heroes.slice().sort((a, b) => b.games - a.games || a.avg - b.avg)[0] ?? null;
  const tribes = groupsOf(cur, (r) => (r.dominantTribe ?? null) as Tribe | null).filter((g) => g.games >= minGames);
  const bestTribe = (tribes.sort((a, b) => a.avg - b.avg || b.games - a.games)[0] ?? null) as (Group & { id: Tribe }) | null;
  let best = 0, run = 0;
  for (const r of cur) { if (r.placement === null) continue; run = r.placement <= 4 ? run + 1 : 0; best = Math.max(best, run); }
  // The current streak is the player's, whatever the window: counted back from their newest game.
  let now = 0;
  for (let i = dated.length - 1; i >= 0; i--) { const pl = dated[i]!.placement; if (pl === null) continue; if (pl <= 4) now++; else break; }
  const rated = dated.filter((r) => r.ratingAfter !== null);
  return {
    games: cur.length, prevGames: prev ? prev.length : null,
    mmrNow: rated.length ? Math.round(rated[rated.length - 1]!.ratingAfter!) : null, mmrChange: c.change, prevMmrChange: p ? p.change : null,
    avg: c.avg, prevAvg: p ? p.avg : null, top4: c.top4, prevTop4: p ? p.top4 : null,
    firsts: c.firsts, prevFirsts: prev ? (p ? p.firsts : 0) : null, apm: c.apm, prevApm: p ? p.apm : null,
    dist, bestHero, mostPlayed, bestTribe, streakNow: now, streakBest: best,
    recent: cur.slice(-RECENT).reverse(),
  };
}

// ── Motion: the numbers count up once, the panels rise in once (reduced motion: neither) ───────────────────────────

const reduced = (): boolean => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

/** A number that counts from its last value to this one (650 ms on arrival, 380 ms on a change), written straight into
 *  its text node: no re-render per frame and no layout read. */
const CountUp = memo(function CountUp({ value, fmt }: { value: number; fmt: (v: number) => string }) {
  const el = useRef<HTMLSpanElement>(null);
  const from = useRef<number | null>(null);
  useEffect(() => {
    const node = el.current;
    if (!node) return undefined;
    const start = from.current ?? 0;
    from.current = value;
    if (reduced() || start === value) { node.textContent = fmt(value); return undefined; }
    const dur = start === 0 ? 650 : 380;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number): void => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - (1 - k) ** 3;
      node.textContent = fmt(start + (value - start) * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, fmt]);
  return <span ref={el}>{fmt(reduced() ? value : (from.current ?? 0))}</span>;
});

const int = (v: number): string => String(Math.round(v));
const signed = (v: number): string => (Math.round(v) > 0 ? `+${Math.round(v)}` : String(Math.round(v)));
const oneDp = (v: number): string => v.toFixed(1);
const pct = (v: number): string => `${Math.round(v)}%`;

function Change({ v, better, fmt, vs }: { v: number | null; better: 'up' | 'down'; fmt: (v: number) => string; vs: string }) {
  if (v === null) return <span className="ctd-vs">{vs ? 'Nothing to compare yet' : 'All time'}</span>;
  if (Math.abs(v) < 0.05) return <span className="ctd-chg flat">No change <span className="ctd-vs">{vs}</span></span>;
  const good = better === 'up' ? v > 0 : v < 0;
  return <span className={`ctd-chg ${good ? 'up' : 'down'}`}><i aria-hidden="true">{v > 0 ? '▲' : '▼'}</i>{fmt(Math.abs(v))} <span className="ctd-vs">{vs}</span></span>;
}

function Kpi({ label, value, change, i }: { label: string; value: ReactNode; change: ReactNode; i: number }) {
  return (
    <div className="ctd-kpi ctd-rise" style={{ '--i': i } as React.CSSProperties}>
      <span className="ctd-label">{label}</span>
      <span className="ctd-kv">{value}</span>
      <span className="ctd-kd">{change}</span>
    </div>
  );
}

// ── The placement distribution ──────────────────────────────────────────────────────────────────────────────────

function Distribution({ dist, avg }: { dist: readonly number[]; avg: number | null }) {
  const total = dist.reduce((a, b) => a + b, 0);
  const hi = Math.max(1, ...dist);
  return (
    <div className="ctd-dist" role="list" aria-label="Placements, 1st to 8th">
      {dist.map((n, i) => {
        const place = i + 1;
        const share = total ? Math.round((n / total) * 100) : 0;
        return (
          <div key={place} className={`ctd-drow ${place === 1 ? 'first' : place <= 4 ? 'top4' : 'out'}`} role="listitem" aria-label={`${ordinalOf(place)}: ${n} games, ${share}%`}>
            <span className="ctd-dplace">{ordinalOf(place)}</span>
            <span className="ctd-dtrack"><span className="ctd-dfill" style={{ '--w': n / hi } as React.CSSProperties} /></span>
            <span className="ctd-dn"><b>{n}</b><span>{share}%</span></span>
          </div>
        );
      })}
      <div className="ctd-dfoot">
        <span>Average place <b>{avg === null ? '-' : avg.toFixed(1)}</b></span>
        <span>Top 4 <b>{total ? `${Math.round((dist.slice(0, 4).reduce((a, b) => a + b, 0) / total) * 100)}%` : '-'}</b></span>
      </div>
    </div>
  );
}

// ── Highlights and the recent games strip ───────────────────────────────────────────────────────────────────────

function Highlight({ label, art, medal, big, name, sub, i }: { label: string; art?: string; medal?: ReactNode; big?: ReactNode; name: ReactNode; sub: ReactNode; i: number }) {
  return (
    <div className="ctd-hl ctd-rise" style={{ '--i': i } as React.CSSProperties}>
      <span className="ctd-hlart" aria-hidden="true">
        {art ? <img src={art} alt="" draggable={false} decoding="sync" loading="lazy" /> : medal ?? <span className="ctd-hlbig">{big}</span>}
      </span>
      <span className="ctd-hlbody">
        <span className="ctd-label">{label}</span>
        <span className="ctd-hlname">{name}</span>
        <span className="ctd-hlsub">{sub}</span>
      </span>
    </div>
  );
}

const placeClass = (p: number | null): string => (p === null ? 'none' : p === 1 ? 'first' : p <= 4 ? 'top4' : 'out');

const RecentGames = memo(function RecentGames({ games, art, onOpen }: { games: readonly CareerRun[]; art?: (heroId: string) => string | undefined; onOpen?: (id: number) => void }) {
  return (
    <div className="ctd-recent" role="list" aria-label="Recent games, newest first">
      {games.map((r, i) => {
        const name = getHero(r.heroId).name;
        const src = art?.(r.heroId);
        const d = r.ratingDelta;
        const body = (
          <>
            <span className="ctd-gart">
              {src ? <img src={src} alt="" draggable={false} decoding="sync" loading="lazy" /> : <span className="ctd-gnoart">{name.slice(0, 1)}</span>}
              <span className={`ctd-gplace ${placeClass(r.placement)}`}>{r.placement === null ? '-' : r.placement}</span>
            </span>
            <span className={`ctd-gd ${d === null || d === 0 ? '' : d > 0 ? 'up' : 'down'}`}>{d === null ? 'Unrated' : d > 0 ? `+${d}` : d}</span>
            <span className="ctd-gwhen">{playedOnText(r.atMs).replace(/, \d{4}$/, '')}</span>
          </>
        );
        const label = `${name}, ${r.placement === null ? 'no placement' : ordinalOf(r.placement)}${d === null ? '' : `, ${d > 0 ? '+' : ''}${d} MMR`}`;
        return onOpen && r.id !== null
          ? <button key={r.id ?? i} type="button" role="listitem" className="ctd-game" aria-label={`${label}. Open in Match History`} onClick={() => onOpen(r.id!)}>{body}</button>
          : <div key={r.id ?? i} role="listitem" className="ctd-game" aria-label={label}>{body}</div>;
      })}
    </div>
  );
});

// ── The page ────────────────────────────────────────────────────────────────────────────────────────────────────

export function TrendsDashboard({ runs, window_, nowMs, live, own, art, onOpenRun, onWindow }: {
  runs: readonly CareerRun[]; window_: TrendWindow; nowMs: number; live: number | null; own: boolean;
  art?: (heroId: string) => string | undefined; onOpenRun?: (runId: number) => void; onWindow?: (w: TrendWindow) => void;
}) {
  const s = useMemo(() => trendsSummary(runs, window_, nowMs), [runs, window_, nowMs]);
  const { cur } = useMemo(() => trendRuns(runs, window_, nowMs), [runs, window_, nowMs]);
  const mmr = useMemo(() => mmrGeo(cur, live, nowMs, (isPhone() ? PHONE_HERO_D : HERO_D)), [cur, live, nowMs]);
  // Smoothing that suits the window: 10 games, longer over a long run so the line reads as form, not noise.
  const roll = Math.max(10, Math.round(cur.length / 7));
  const form = useMemo(() => top4Geo(cur, (isPhone() ? PHONE_SMALL_D : SMALL_D), false, roll), [cur, roll]);
  const activity = useMemo(() => gamesGeo(cur, window_, nowMs, (isPhone() ? PHONE_SMALL_D : SMALL_D)), [cur, window_, nowMs]);
  const vs = window_ === 'all' ? '' : `vs the ${window_} days before`;
  const d = (a: number | null, b: number | null): number | null => (a === null || b === null ? null : a - b);
  const mmrNow = live ?? s.mmrNow;

  if (runs.length === 0) {
    return (
      <div className="ctd ctd-emptypage">
        <PhEmpty title="Your trends start with your first game" sub="Finish a lobby run and your rating, placements, best heroes and streaks show up here." />
      </div>
    );
  }
  if (s.games === 0) {
    return (
      <div className="ctd ctd-emptypage">
        <PhEmpty
          title={`No games in the last ${window_} days`}
          sub="Your trends for this window fill in as you play. Your whole career is one tap away."
          action={onWindow ? <PhButton variant="primary" onClick={() => onWindow('all')}>Show all time</PhButton> : undefined}
        />
      </div>
    );
  }
  const rankNow = mmrNow === null ? null : rankLabel(Math.floor(mmrNow / POINTS_PER_DIVISION));
  const hero = (id: string): string => getHero(id).name;
  const few = s.games < 4;
  return (
    <div className="ctd" key={String(window_)}>
      <div className="ctd-kpis">
        <Kpi i={0} label="Rating" value={s.mmrChange === null ? '-' : <CountUp value={s.mmrChange} fmt={signed} />} change={<span className="ctd-vs">{mmrNow === null ? 'Unrated' : `${mmrNow} now${rankNow ? `, ${rankNow}` : ''}`}</span>} />
        <Kpi i={1} label={isPhone() ? 'Avg place' : 'Average place'} value={s.avg === null ? '-' : <CountUp value={s.avg} fmt={oneDp} />} change={<Change v={d(s.avg, s.prevAvg)} better="down" fmt={oneDp} vs={vs} />} />
        <Kpi i={2} label="Top 4" value={s.top4 === null ? '-' : <CountUp value={s.top4} fmt={pct} />} change={<Change v={d(s.top4, s.prevTop4)} better="up" fmt={pct} vs={vs} />} />
        <Kpi i={3} label="1st place" value={<CountUp value={s.firsts} fmt={int} />} change={<Change v={d(s.firsts, s.prevFirsts)} better="up" fmt={int} vs={vs} />} />
        <Kpi i={4} label="Games" value={<CountUp value={s.games} fmt={int} />} change={<Change v={d(s.games, s.prevGames)} better="up" fmt={int} vs={vs} />} />
        <Kpi i={5} label={isPhone() ? 'Actions / min' : 'Actions per minute'} value={s.apm === null ? '-' : <CountUp value={s.apm} fmt={oneDp} />} change={<Change v={d(s.apm, s.prevApm)} better="up" fmt={oneDp} vs={vs} />} />
      </div>

      <div className="ctd-main">
        <section className="ctd-card ctd-hero ctd-rise" style={{ '--i': 2 } as React.CSSProperties} aria-label="Rating">
          <header className="ctd-head">
            <span className="ctd-title">Rating</span>
            {rankNow && <span className="ctd-headv">{rankNow}<b>{mmrNow}</b></span>}
          </header>
          <BigChart geo={mmr} own={own} kind="mmr" emptyText={few ? 'Play a few more rated games to draw your rating line' : 'No rated games in this window'} />
        </section>
        <section className="ctd-card ctd-rise" style={{ '--i': 3 } as React.CSSProperties} aria-label="Placements">
          <header className="ctd-head"><span className="ctd-title">Placements</span><span className="ctd-headsub">{s.games} {s.games === 1 ? 'game' : 'games'}</span></header>
          <Distribution dist={s.dist} avg={s.avg} />
        </section>
      </div>

      <div className="ctd-hls">
        {s.bestHero
          ? <Highlight i={4} label="Best hero" art={art?.(s.bestHero.id)} name={hero(s.bestHero.id)} sub={<><b>{s.bestHero.avg.toFixed(1)}</b> average place in {s.bestHero.games} games</>} />
          : <Highlight i={4} label="Best hero" big="?" name="Not yet" sub="Play a hero twice to rank it" />}
        {s.bestTribe
          ? <Highlight i={5} label="Best tribe" medal={hasTribeMedal(s.bestTribe.id) ? <TribeMedal tribe={s.bestTribe.id} /> : undefined} big={TRIBE_LABEL[s.bestTribe.id].slice(0, 1)} name={TRIBE_LABEL[s.bestTribe.id]} sub={<><b>{s.bestTribe.avg.toFixed(1)}</b> average place in {s.bestTribe.games} games</>} />
          : <Highlight i={5} label="Best tribe" big="?" name="Not yet" sub="Play a tribe twice to rank it" />}
        <Highlight i={6} label="Top 4 streak" big={s.streakNow} name={s.streakNow === 0 ? 'Not on one now' : s.streakNow === 1 ? '1 game now' : `${s.streakNow} games now`} sub={<>Best in this window <b>{s.streakBest}</b></>} />
        {s.mostPlayed && <Highlight i={7} label="Most played" art={art?.(s.mostPlayed.id)} name={hero(s.mostPlayed.id)} sub={<><b>{s.mostPlayed.games}</b> games, {s.mostPlayed.top4}% Top 4</>} />}
      </div>

      <section className="ctd-card ctd-rise" style={{ '--i': 6 } as React.CSSProperties} aria-label="Recent games">
        <header className="ctd-head"><span className="ctd-title">Recent games</span>{onOpenRun && <span className="ctd-headsub">{isPhone() ? 'Tap' : 'Click'} a game to open it</span>}</header>
        <RecentGames games={s.recent} art={art} onOpen={onOpenRun} />
      </section>

      {!few && (
        <div className="ctd-pair">
          <section className="ctd-card ctd-rise" style={{ '--i': 7 } as React.CSSProperties} aria-label="Form">
            <header className="ctd-head"><span className="ctd-title">Form</span><span className="ctd-headsub">Top 4 rate, averaged over {roll} games</span></header>
            <BigChart geo={form} own={own} kind="top4" />
          </section>
          <section className="ctd-card ctd-rise" style={{ '--i': 8 } as React.CSSProperties} aria-label="Activity">
            <header className="ctd-head"><span className="ctd-title">Activity</span><span className="ctd-headsub">Games each day</span></header>
            <BigChart geo={activity} own={own} kind="games" />
          </section>
        </div>
      )}
    </div>
  );
}
