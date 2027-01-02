/**
 * THE REPLAY'S TIMELINE (R-REPLAY-SCRUB-01). Pure: no store, no clock.
 *
 * One line for the whole game, in play time (ms at 1x). Each recorded frame owns a stretch of it:
 *
 *   SHOP FRAME   from the moment the action landed to the next one: the recorded gap, word for word.
 *   FIGHT        its entrance, then every beat of the fight at its authored length, then whatever the recorded player
 *                spent looking at the result. So a point inside a fight is a real moment of it, and the handle can be
 *                dropped there. The old bar gave a fight no room at all: it ran out as the fight began.
 *
 * The fight's beats come from `replayBeats` and `holdMs`, the arena's own list and clock, so a time here and a beat
 * there are the same moment.
 */
import type { CombatEvent } from '@game/core';
import type { CombatFrame, RoundMark, ShopFrame, ShopView } from '@game/sim';
import { getChoreoConfig } from '../choreo/choreoConfig';
import { holdMs } from '../choreo/clock';
import { deathWaitHoldMs } from '../choreo/deathWait';
import { replayBeats, replayOrder } from '../choreo/replayOrder';

export type ReplayFrameFull = ShopFrame | CombatFrame;

/** A fight's entrance when the replay plays into it: the gate, the reveal and the settle before the first hit. */
export const FIGHT_LEAD_MS = 3300;
/** What is left of the entrance when the replay jumps straight into a fight (the arena's own settle). */
export const FIGHT_JUMP_LEAD_MS = 800;
/** The least time a result stays up after the last hit. */
export const FIGHT_TAIL_MS = 1200;

export interface FightSpan {
  /** When the arena's beat counter reads k, ms after the entrance: 0 is the boards standing, k means k beats are shown. */
  beatAt: number[];
  /** The whole fight without the entrance and the result. */
  arenaMs: number;
  /** Deaths, as ms after the entrance: the ticks on the bar. */
  deaths: { atMs: number; side: 'you' | 'foe' }[];
}

export interface TimelineSeg {
  index: number;
  kind: 'shop' | 'combat';
  wave: number;
  start: number;
  len: number;
  /** The recorded time of the frame, on the recording's own clock. */
  tMs: number;
  /** Recorded ms to the next frame (0 for the last). */
  gap: number;
  fight?: FightSpan;
}

export type MomentKind = 'tier' | 'triple' | 'rune' | 'ancient' | 'loss';
export interface KeyMoment { kind: MomentKind; index: number; wave: number; at: number; label: string }

export interface TimelineRound {
  wave: number;
  start: number;
  end: number;
  /** Where the fight begins (its first beat is a moment later); undefined when none was recorded. */
  fightStart?: number;
  result?: 'win' | 'loss' | 'draw';
}

export interface ReplayTimeline {
  segs: TimelineSeg[];
  rounds: TimelineRound[];
  moments: KeyMoment[];
  total: number;
}

/** The beats of one recorded fight on the arena's clock. Never throws: a fight this build cannot read is one long beat. */
export function fightSpanOf(f: Pick<CombatFrame, 'events'>): FightSpan {
  try {
    const events: CombatEvent[] = f.events ?? [];
    const beats = replayBeats(events);
    const order = replayOrder(events);
    const beatAt: number[] = [0];
    const deaths: FightSpan['deaths'] = [];
    let t = 0;
    beats.forEach((b, k) => {
      t += holdMs(b, beats[k - 1], 1) + deathWaitHoldMs(beats[k - 1], 1);
      beatAt.push(t);
      for (let i = b.start; i < b.end; i++) {
        const e = order[i];
        if (e?.type === 'death' && !e.rise) deaths.push({ atMs: t, side: e.side === 'player' ? 'you' : 'foe' });
      }
    });
    return { beatAt, arenaMs: t + getChoreoConfig().finalHold + deathWaitHoldMs(beats[beats.length - 1], 1), deaths };
  } catch {
    return { beatAt: [0], arenaMs: 1500, deaths: [] };
  }
}

/** The arena's beat counter `ms` after the entrance. Its last value is the finished fight. */
export function beatAtMs(f: FightSpan, ms: number): number {
  let lo = 0, hi = f.beatAt.length - 1, ans = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (f.beatAt[mid]! <= ms) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

/** When beat `k` is on screen, ms after the entrance (past the last beat: the end of the fight). */
export const msOfBeat = (f: FightSpan, k: number): number => (k >= f.beatAt.length ? f.arenaMs : f.beatAt[Math.max(0, k)] ?? 0);

/** The stretch that holds `at`. */
export function segAt(tl: ReplayTimeline, at: number): TimelineSeg | undefined {
  const s = tl.segs;
  let lo = 0, hi = s.length - 1, ans = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (s[mid]!.start <= at) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return s[ans];
}

export function roundAt(tl: ReplayTimeline, at: number): TimelineRound | undefined {
  let out = tl.rounds[0];
  for (const r of tl.rounds) if (r.start <= at) out = r;
  return out;
}

/** `stepMs` turns a recorded gap into the shop step the clock plays at 1x. */
export function buildReplayTimeline(frames: readonly ReplayFrameFull[], marks: readonly RoundMark[], stepMs: (deltaMs: number | undefined) => number): ReplayTimeline {
  const segs: TimelineSeg[] = [];
  let at = 0;
  frames.forEach((f, index) => {
    const next = frames[index + 1];
    const gap = next ? Math.max(0, next.tMs - f.tMs) : 0;
    let len: number;
    let fight: FightSpan | undefined;
    if (f.kind === 'combat') {
      fight = fightSpanOf(f);
      len = Math.max(gap, FIGHT_LEAD_MS + fight.arenaMs + FIGHT_TAIL_MS);
    } else len = next ? stepMs(next.tMs - f.tMs) : stepMs(undefined);
    segs.push({ index, kind: f.kind, wave: f.wave, start: at, len, tMs: f.tMs, gap, ...(fight ? { fight } : {}) });
    at += len;
  });
  const byWave = new Map(marks.map((m) => [m.wave, m] as const));
  const rounds: TimelineRound[] = [];
  for (const s of segs) {
    let r = rounds[rounds.length - 1];
    if (!r || r.wave !== s.wave) { const m = byWave.get(s.wave); r = { wave: s.wave, start: s.start, end: s.start, ...(m?.result ? { result: m.result } : {}) }; rounds.push(r); }
    r.end = s.start + s.len;
    if (s.kind === 'combat' && r.fightStart === undefined) r.fightStart = s.start;
  }
  return { segs, rounds, moments: keyMomentsOf(frames, segs), total: at };
}

/** The moments a viewer jumps between: a higher Tier, a triple, a rune, an Ancient, a fight that cost Health. */
export function keyMomentsOf(frames: readonly ReplayFrameFull[], segs: readonly TimelineSeg[]): KeyMoment[] {
  const out: KeyMoment[] = [];
  let prev: ShopView | null = null;
  frames.forEach((f, index) => {
    const seg = segs[index]!;
    const add = (kind: MomentKind, label: string, at = seg.start): void => { out.push({ kind, index, wave: f.wave, at, label }); };
    if (f.kind === 'combat') {
      if ((f.resolveLost ?? 0) > 0) add('loss', `Lost ${f.resolveLost} Health`, seg.start + FIGHT_LEAD_MS + (seg.fight?.arenaMs ?? 0));
      return;
    }
    const v = f.view;
    if (prev) {
      if (v.tier > prev.tier) add('tier', `Tier ${v.tier}`);
      if ((v.triplesMade ?? 0) > (prev.triplesMade ?? 0)) add('triple', 'Triple');
    }
    if (f.cause === 'buyRune') add('rune', 'Rune');
    if (f.cause === 'pickAncient') add('ancient', 'Ancient');
    prev = v;
  });
  return out;
}

/** A moment is shown from a little before it, so the viewer sees it happen. */
export const MOMENT_RUN_UP_MS = 1200;
export function momentStart(tl: ReplayTimeline, m: KeyMoment): number {
  const prev = m.kind === 'loss' ? tl.segs[m.index] : tl.segs[m.index - 1];
  return Math.max(prev?.start ?? 0, m.at - MOMENT_RUN_UP_MS);
}

/** The next (or previous) key moment from `at`. */
export function stepMoment(tl: ReplayTimeline, at: number, dir: 1 | -1): KeyMoment | undefined {
  if (dir === 1) return tl.moments.find((m) => momentStart(tl, m) > at + 50);
  for (let i = tl.moments.length - 1; i >= 0; i--) if (momentStart(tl, tl.moments[i]!) < at - 1500) return tl.moments[i];
  return undefined;
}

/** m:ss */
export function clockText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
