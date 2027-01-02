/**
 * SCRUBBING AND THE REPLAY TOOLS (R-REPLAY-SCRUB-01, R-REPLAY-TOOLS-01), through the real store and player over a
 * captured bot run whose clock is stretched to a person's pace.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BOT, combatFrameOf, createLobbyRun, deltaShopFrameOf, reduce, shopFrameOf,
  type ReplayFrame, type ReplayV2, type ShopView,
} from '@game/sim';
import {
  beginReplayScrub, endReplay, endReplayScrub, pauseReplay, replayFrame, replayPlayheadMs, replayTimeline, resumeReplay, seekReplayPhase, seekReplayTo,
  setReplayShow, setReplaySkipWaits, setReplaySpeed, startReplay, stepReplay, stepReplayMoment, stepReplayRound,
} from './replayPlayer';
import { attachFightArena, noteFightBeat } from './fightSeek';
import { scrubHushed } from './replayRate';
import { beatAtMs, FIGHT_JUMP_LEAD_MS, FIGHT_LEAD_MS, momentStart, msOfBeat, type ReplayTimeline, type TimelineSeg } from './replayTimeline';
import { replayBeats } from '../choreo/replayOrder';
import { useGame } from '../store';

/** 2 s an action, 20 s a fight. */
function capture(stopAtWave: number): ReplayFrame[] {
  let s = createLobbyRun(4242, 'brackus');
  const first = shopFrameOf(s, 'turnStart', 0);
  const frames: ReplayFrame[] = [first];
  let last: ShopView = first.view;
  let t = 0, guard = 0;
  while (s.phase !== 'gameover' && guard++ < 4000) {
    if (s.wave >= stopAtWave && s.phase === 'recruit') break;
    const a = DEFAULT_BOT.act(s), n = reduce(s, a);
    if (n === s) break;
    t += s.phase === 'combat' ? 20_000 : 2000;
    if (a.type === 'faceOmen' && n.lastCombat) frames.push(combatFrameOf(s, n, t));
    else if (n.phase === 'recruit' && s.phase !== 'recruit') { const f = shopFrameOf(n, 'turnStart', t); frames.push(f); last = f.view; }
    else if (n.phase === 'recruit') { const d = deltaShopFrameOf(last, n, a.type, t); frames.push(d.frame); last = d.view; }
    s = n;
  }
  return frames;
}
const frames = capture(6);
const replay: ReplayV2 = {
  version: 2, seed: 4242, heroId: 'brackus', mode: 'lobby', author: 'brackus', patch: 'test', frames,
  result: { placement: 1, record: { wins: 0, losses: 0, draws: 0 }, finalBoard: null },
};
const session = (): NonNullable<ReturnType<typeof useGame.getState>['replaySession']> => useGame.getState().replaySession!;
const epoch = (): number => useGame.getState().replaySeekEpoch;
let tl: ReplayTimeline;
const fights = (): TimelineSeg[] => tl.segs.filter((s) => s.kind === 'combat');
/** The biggest recorded fight. */
const bigFight = (): TimelineSeg => fights().reduce((a, b) => (b.fight!.beatAt.length > a.fight!.beatAt.length ? b : a));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  localStorageSafe(() => localStorage.clear());
  setReplaySkipWaits(false);
  startReplay(replay);
  tl = replayTimeline()!;
});
afterEach(() => { endReplay(); vi.useRealTimers(); });
function localStorageSafe(f: () => void): void { try { f(); } catch { /* node has none */ } }

describe('one line for the whole game', () => {
  it('every frame owns a stretch, back to back, and a fight is as long as it plays', () => {
    let at = 0;
    for (const s of tl.segs) { expect(s.start).toBeCloseTo(at, 6); expect(s.len).toBeGreaterThan(0); at += s.len; }
    expect(tl.total).toBeCloseTo(at, 6);
    for (const r of tl.rounds.filter((x) => x.fightStart !== undefined)) {
      const f = tl.segs.find((s) => s.start === r.fightStart)!;
      expect(r.end - r.fightStart!, 'the round goes on through its fight').toBeGreaterThanOrEqual(FIGHT_LEAD_MS + f.fight!.arenaMs);
    }
  });

  it('a fight is cut into the arena\'s own beats, in order, and time and beat map back to each other', () => {
    const f = bigFight(), raw = replayFrame(f.index)!;
    if (raw.kind !== 'combat') throw new Error('a fight');
    expect(f.fight!.beatAt).toHaveLength(replayBeats(raw.events).length + 1);
    f.fight!.beatAt.forEach((ms, k) => {
      if (k) expect(ms).toBeGreaterThanOrEqual(f.fight!.beatAt[k - 1]!);
      if (ms !== f.fight!.beatAt[k + 1]) expect(beatAtMs(f.fight!, ms)).toBe(k);
      expect(msOfBeat(f.fight!, k)).toBe(ms);
    });
    expect(f.fight!.deaths).toHaveLength(raw.events.filter((e) => e.type === 'death' && !e.rise).length);
  });
});

describe('the handle stays where it is put', () => {
  it('in the middle of a think: no snap back to the last action, paused or playing', () => {
    pauseReplay();
    const s = tl.segs[2]!, at = s.start + 1300;
    seekReplayTo(at);
    expect(session().index).toBe(2);
    expect(replayPlayheadMs()).toBeCloseTo(at, 3);
    vi.advanceTimersByTime(5000);
    expect(replayPlayheadMs(), 'paused: it holds').toBeCloseTo(at, 3);
    resumeReplay();
    vi.advanceTimersByTime(400);
    expect(replayPlayheadMs()).toBeCloseTo(at + 400, 0);
    vi.advanceTimersByTime(400);
    expect(session().index, 'the next action lands after what was left, not after a whole step').toBe(3);
  });

  it('moving inside the think on screen does not rebuild the Shop', () => {
    pauseReplay();
    seekReplayTo(tl.segs[2]!.start + 100);
    const e = epoch();
    seekReplayTo(tl.segs[2]!.start + 900);
    seekReplayTo(tl.segs[2]!.start + 1800);
    expect(epoch()).toBe(e);
    seekReplayTo(tl.segs[4]!.start + 10);
    expect(epoch(), 'another frame is a jump').toBe(e + 1);
  });

  it('a drag holds the game, is silent, and plays on from where it is let go', () => {
    expect(session().playing).toBe(true);
    beginReplayScrub();
    expect(session().playing).toBe(false);
    expect(scrubHushed()).toBe(true);
    const at = tl.segs.filter((s) => s.kind === 'shop')[4]!.start + 700;
    seekReplayTo(at);
    vi.advanceTimersByTime(3000);
    expect(replayPlayheadMs()).toBeCloseTo(at, 3);
    endReplayScrub();
    expect(session().playing).toBe(true);
    expect(scrubHushed()).toBe(false);
    vi.advanceTimersByTime(200);
    expect(replayPlayheadMs()).toBeCloseTo(at + 200, 0);
    pauseReplay();
    beginReplayScrub();
    endReplayScrub();
    expect(session().playing, 'a paused replay stays paused').toBe(false);
  });
});

describe('inside a fight', () => {
  const arena = (beats: number): { seeks: number[]; ended: number; off: () => void } => {
    const out = { seeks: [] as number[], ended: 0, off: () => {} };
    out.off = attachFightArena({ seek: (k) => { out.seeks.push(k); noteFightBeat(k, 1); }, end: () => { out.ended += 1; } }, beats);
    return out;
  };

  it('a point in a fight is that beat of it, asked for once the fight is on screen', () => {
    const f = bigFight(), k = Math.floor(f.fight!.beatAt.length / 2), beat = beatAtMs(f.fight!, msOfBeat(f.fight!, k));
    pauseReplay();
    const at = f.start + FIGHT_LEAD_MS + msOfBeat(f.fight!, beat) + 1;
    seekReplayTo(at);
    expect(session().phase).toBe('combat');
    expect(replayPlayheadMs()).toBeCloseTo(at, 3);
    const a = arena(f.fight!.beatAt.length - 1);
    expect(a.seeks).toEqual([beat]);
    const e = epoch();
    seekReplayTo(f.start + FIGHT_LEAD_MS + 1);
    expect(a.seeks, 'dragging back inside it drives the same arena').toEqual([beat, 0]);
    expect(epoch()).toBe(e);
    a.off();
  });

  it('a drop late in a fight from a Shop: the handle waits there, and an arena rebuilt before it drew is asked again', () => {
    const seg = bigFight(), k = seg.fight!.beatAt.length - 2;
    const at = seg.start + FIGHT_LEAD_MS + msOfBeat(seg.fight!, k) + 1;
    seekReplayTo(at);
    vi.advanceTimersByTime(300);
    expect(replayPlayheadMs()).toBeCloseTo(at - 1, 0);
    const seeks: number[] = [];
    const arena = { seek: (n: number): void => { seeks.push(n); }, end: (): void => undefined };
    attachFightArena(arena, seg.fight!.beatAt.length)();
    attachFightArena(arena, seg.fight!.beatAt.length)();
    expect(seeks).toEqual([k, k]);
  });

  it('opening a fight starts just before its first hit, and the playhead follows the beats', () => {
    const f = bigFight();
    seekReplayPhase(f.wave, 'combat');
    expect(session().index).toBe(f.index);
    expect(replayPlayheadMs()).toBeCloseTo(f.start + FIGHT_LEAD_MS - FIGHT_JUMP_LEAD_MS, 0);
    vi.advanceTimersByTime(FIGHT_JUMP_LEAD_MS);
    const a = arena(f.fight!.beatAt.length - 1);
    noteFightBeat(3, 1);
    expect(replayPlayheadMs()).toBeCloseTo(f.start + FIGHT_LEAD_MS + msOfBeat(f.fight!, 3), 0);
    pauseReplay();
    const held = replayPlayheadMs();
    vi.advanceTimersByTime(4000);
    expect(replayPlayheadMs(), 'a paused fight does not move on').toBe(held);
    a.off();
  });

  it('pause reaches the arena itself', () => {
    const src = readFileSync(fileURLToPath(new URL('../Recruit.tsx', import.meta.url)), 'utf8');
    expect(src).toMatch(/useCombatReplay\(run\.lastCombat,[^\n]*paused:[^\n]*\|\| replayHeld/);
    expect(src).toMatch(/const replayHeld = useGame\(\(s\) => !!s\.replaySession && !s\.replaySession\.playing\)/);
  });
});

describe('the tools', () => {
  const finishFight = (): void => { useGame.setState({ combatReplayDone: true }); vi.advanceTimersByTime(1300); };

  it('Fights plays one fight after the other, and then the recording is over', () => {
    setReplayShow('fights');
    const order = fights().map((f) => f.index);
    expect(session().index).toBe(order[0]);
    for (const i of order.slice(1)) { finishFight(); expect(session().index).toBe(i); expect(session().playing).toBe(true); }
    finishFight();
    expect(session().ended).toBe(true);
  });

  it('Shops goes from one Shop to the next', () => {
    setReplayShow('shops');
    for (let i = 0; i < 400 && !session().ended; i++) { expect(session().phase).toBe('shop'); vi.advanceTimersByTime(1000); }
    expect(session().ended).toBe(true);
  });

  it('Skip waits jumps over a long think; off, the think plays in full', () => {
    const long: ReplayV2 = { ...replay, frames: replay.frames.map((f, i) => (i < 2 ? f : { ...f, tMs: f.tMs + 60_000 })) };
    startReplay(long);
    vi.advanceTimersByTime(2100);
    expect(session().index).toBe(1);
    vi.advanceTimersByTime(10_000);
    expect(session().index, 'word for word by default').toBe(1);
    setReplaySkipWaits(true);
    vi.advanceTimersByTime(1400);
    expect(session().index).toBe(2);
  });

  it('a step is one action, and pauses; a round step lands on its Shop', () => {
    const e = epoch();
    stepReplay(1);
    expect([session().index, session().playing]).toEqual([1, false]);
    expect(epoch(), 'a step forward is the action itself, not a jump').toBe(e);
    stepReplay(1); stepReplay(-1);
    expect(session().index).toBe(1);
    stepReplayRound(1);
    expect(replayPlayheadMs()).toBeCloseTo(tl.rounds[1]!.start, 3);
    stepReplayRound(1); stepReplayRound(-1);
    expect(session().round).toBe(tl.rounds[1]!.wave);
  });

  it('big moments are found in the recording and shown from just before', () => {
    const tiers = tl.moments.filter((m) => m.kind === 'tier');
    expect(tiers.length).toBeGreaterThan(0);
    for (const m of tl.moments) expect(momentStart(tl, m)).toBeLessThan(m.at);
    pauseReplay();
    const first = tl.moments.find((m) => momentStart(tl, m) > 50)!;
    stepReplayMoment(1);
    expect(replayPlayheadMs()).toBeCloseTo(momentStart(tl, first), 3);
  });

  it('speed changes keep the place', () => {
    vi.advanceTimersByTime(1000);
    const at = replayPlayheadMs();
    setReplaySpeed(5);
    expect(replayPlayheadMs()).toBeCloseTo(at, 0);
  });
});
