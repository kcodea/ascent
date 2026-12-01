import { afterEach, describe, expect, it } from 'vitest';
import {
  MID_GAME_REF_VERSION, createRunLobby, loadMidGameReference, midGameWinsOf, registerOpponents, scoreBoard,
  type BoardSnapshot, type StrengthReference, type StrengthScore,
} from '@game/sim';
import { createStrengthScorer, type IdleDeadlineLike, type StrengthScorer } from './strengthScorer';
import {
  MID_GAME_SELF, forgetMidGame, midGameKey, midGameRoundsOf, midGameScorer, midGameSettled, queueMidGameBoard, queueMidGameOpponents, resetMidGameScoring,
} from './index';

/**
 * MID GAME STRENGTH, the app's background half (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01: "each round is simulated
 * against 100 random boards of the same round ... how many wins or ties they get for each of the three rounds"). Each
 * seat's round 7, 8 and 9 boards are queued in the background scorer against the Mid Game set; the record reads the
 * round scores when the game ends. The scorer itself is the board strength scorer (`boardStrength.test.ts`): here it
 * is pointed at a cut-down Mid Game set so a test runs a handful of fights.
 */

const midP = loadMidGameReference();
/** The first `n` boards of each round of the real set: same rules (one fight each, a tie is a win), fewer fights. */
const small = async (n = 4): Promise<StrengthReference> => {
  const ref = await midP;
  return { ...ref, waves: Object.fromEntries(Object.entries(ref.waves).map(([w, boards]) => [w, boards.slice(0, n)])) };
};
const boardOf = (ref: StrengthReference, wave: number, i: number): BoardSnapshot => ({ ...ref.waves[String(wave)]![i]!, wave, setId: ref.setId } as BoardSnapshot);

/** A scorer on a hand-cranked idle queue; `drain` runs it dry. */
function crankedScorer(ref: StrengthReference): { scorer: StrengthScorer; drain(): Promise<void> } {
  let next: ((d?: IdleDeadlineLike) => void) | null = null;
  const scorer = createStrengthScorer({
    loadReference: () => Promise.resolve(ref),
    requestSlice: (fn) => { next = fn; return () => { next = null; }; },
    setTimer: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
  });
  return {
    scorer,
    async drain() {
      for (let i = 0; i < 10_000; i++) {
        const f = next; next = null;
        if (f) { f({ didTimeout: false, timeRemaining: () => 50 }); continue; }
        await new Promise((r) => setTimeout(r, 0));
        if (!next) return;
      }
      throw new Error('the scorer never went idle');
    },
  };
}

afterEach(() => resetMidGameScoring());

describe('queueing a seat\'s mid game boards', () => {
  it('scores the round 7, 8 and 9 boards and nothing else, as fights won or tied out of 100', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetMidGameScoring(scorer);
    const r6 = { ...boardOf(full, 7, 20), wave: 6 } as BoardSnapshot;
    const r7 = boardOf(full, 7, 20); const r8 = boardOf(full, 8, 21); const r9 = boardOf(full, 9, 22);
    const r10 = { ...boardOf(full, 9, 23), wave: 10 } as BoardSnapshot;
    for (const b of [r6, r7, r8, r9, r10]) queueMidGameBoard(11, MID_GAME_SELF, b);
    expect(scorer.pending(midGameKey(11, MID_GAME_SELF))).toBe(3); // rounds 6 and 10 were never queued
    await drain();
    const want = [r7, r8, r9].map((b) => ({ round: b.wave, value: midGameWinsOf(scoreBoard(b, ref), b.wave)! }));
    expect(midGameRoundsOf(11)).toEqual({ [MID_GAME_SELF]: want });
    for (const r of want) { expect(Number.isInteger(r.value)).toBe(true); expect(r.value).toBeGreaterThanOrEqual(0); expect(r.value).toBeLessThanOrEqual(100); }
  });

  it('a round still being fought is absent, so the record gives that seat no number yet', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetMidGameScoring(scorer);
    queueMidGameBoard(12, 's3', boardOf(full, 7, 30));
    expect(midGameRoundsOf(12)).toEqual({}); // queued, not fought
    await drain();
    expect(midGameRoundsOf(12).s3!.map((r) => r.round)).toEqual([7]);
  });

  it('an empty board is never fought and scores 0', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetMidGameScoring(scorer);
    queueMidGameBoard(13, MID_GAME_SELF, { ...boardOf(full, 8, 5), minions: [] } as BoardSnapshot);
    expect(scorer.pending(midGameKey(13, MID_GAME_SELF))).toBe(0);
    await drain();
    expect(scorer.fightsRun()).toBe(0);
    expect(midGameRoundsOf(13)).toEqual({ [MID_GAME_SELF]: [{ round: 8, value: 0 }] });
  });

  it('the same board offered again is ignored, and seats and games are kept apart', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetMidGameScoring(scorer);
    const b = boardOf(full, 7, 40);
    queueMidGameBoard(14, MID_GAME_SELF, b);
    queueMidGameBoard(14, MID_GAME_SELF, b);
    queueMidGameBoard(14, MID_GAME_SELF, boardOf(full, 7, 41)); // another round-7 board for the same seat: the first stands
    queueMidGameBoard(14, 's1', boardOf(full, 7, 41));
    queueMidGameBoard(15, MID_GAME_SELF, boardOf(full, 9, 42));
    await drain();
    expect(scorer.fightsRun()).toBe(3 * ref.waves['7']!.length);
    expect(Object.keys(midGameRoundsOf(14)).sort()).toEqual([MID_GAME_SELF, 's1'].sort());
    expect(midGameRoundsOf(14)[MID_GAME_SELF]).toEqual([{ round: 7, value: midGameWinsOf(scoreBoard(b, ref), 7) }]);
    expect(Object.keys(midGameRoundsOf(15))).toEqual([MID_GAME_SELF]);
    expect(midGameKey(14, 's1')).not.toBe(midGameKey(14, MID_GAME_SELF));
    expect(midGameKey(14, 's1')).not.toBe(midGameKey(15, 's1'));
  });

  it('a score from another set version is refused', async () => {
    const stub = {
      enqueue: () => {}, enqueueCarried: () => {}, carried: () => new Map(), pending: () => 0, progress: () => ({ done: 0, total: 0 }),
      rush: () => {}, settled: () => Promise.resolve(new Map()), forget: () => {}, fightsRun: () => 0,
      scores: () => new Map<number, StrengthScore>([[7, { raw: 0.5, ref: 'set2-v2', wave: 7, fights: 160 }], [8, { raw: 0.5, ref: MID_GAME_REF_VERSION, wave: 8, fights: 100 }]]),
    } satisfies StrengthScorer;
    resetMidGameScoring(stub);
    const full = await midP;
    queueMidGameBoard(16, MID_GAME_SELF, boardOf(full, 7, 1));
    queueMidGameBoard(16, MID_GAME_SELF, boardOf(full, 8, 1));
    expect(midGameRoundsOf(16)).toEqual({ [MID_GAME_SELF]: [{ round: 8, value: 50 }] });
  });

  it('settles when the work is done, and forgetting a game drops its work', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetMidGameScoring(scorer);
    queueMidGameBoard(17, MID_GAME_SELF, boardOf(full, 7, 50));
    queueMidGameBoard(17, 's2', boardOf(full, 9, 51));
    let settled = false;
    const done = midGameSettled(17, 60_000).then(() => { settled = true; });
    await drain();
    await done;
    expect(settled).toBe(true);
    expect(Object.keys(midGameRoundsOf(17)).sort()).toEqual([MID_GAME_SELF, 's2'].sort());
    forgetMidGame(17);
    expect(midGameRoundsOf(17)).toEqual({});
    expect(scorer.scores(midGameKey(17, MID_GAME_SELF)).size).toBe(0);
    // A game with nothing queued settles at once.
    await midGameSettled(999, 60_000);
  });

  it('the wait at run end is capped: it resolves with the work unfinished', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer } = crankedScorer(ref); // never cranked
    resetMidGameScoring(scorer);
    queueMidGameBoard(18, MID_GAME_SELF, boardOf(full, 7, 60));
    await midGameSettled(18, 10);
    expect(midGameRoundsOf(18)).toEqual({});
  });
});

describe('queueing the recorded opponents', () => {
  const HEROES = ['albus', 'warden', 'indy', 'myra', 'soren', 'nadja', 'cassen'];
  const pool = (lastWave: (a: number) => number): BoardSnapshot[] => {
    const out: BoardSnapshot[] = [];
    for (let a = 0; a < 7; a++) for (let w = 1; w <= lastWave(a); w++) {
      out.push({
        v: 1, wave: w, heroId: HEROES[a]!, resolve: 30, tier: 3, triples: 0, tribes: ['beast'], threat: 'glass', power: 4,
        minions: [{ cardId: 'alley', attack: 3 + a, health: 2 + w, keywords: [], golden: false }],
        seed: 8100 + a, origin: 'self', author: `Q${a}`, setId: 'set2',
      } as unknown as BoardSnapshot);
    }
    return out;
  };

  it('queues rounds 7, 8 and 9 of every recorded seat, once per game', async () => {
    registerOpponents(pool(() => 12));
    const ref = await small(2);
    const { scorer, drain } = crankedScorer(ref);
    resetMidGameScoring(scorer);
    const lobby = createRunLobby(5151, 'brackus');
    const recorded = lobby.seats.slice(1).filter((s) => s.kind === 'snapshot').map((s) => s.id);
    expect(recorded.length).toBeGreaterThan(0);
    queueMidGameOpponents(21, lobby);
    for (const id of recorded) expect(scorer.pending(midGameKey(21, id)), id).toBe(3);
    expect(scorer.pending(midGameKey(21, MID_GAME_SELF))).toBe(0); // your own boards are queued as you capture them
    queueMidGameOpponents(21, lobby); // again: nothing new
    await drain();
    expect(scorer.fightsRun()).toBe(recorded.length * 3 * 2);
    const rounds = midGameRoundsOf(21);
    for (const id of recorded) expect(rounds[id]!.map((r) => r.round), id).toEqual([7, 8, 9]);
    expect(midGameScorer()).toBe(scorer);
  });
});
