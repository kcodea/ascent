import { afterEach, describe, expect, it } from 'vitest';
import {
  ROUND_SETS_VERSION, createRunLobby, finalBoardSeatBoards, loadRoundSets, midGameWinsOf, registerOpponents, roundWinsOf, scoreBoard, winsOfRaw,
  type BoardSnapshot, type StrengthReference, type StrengthScore,
} from '@game/sim';
import { createStrengthScorer, type IdleDeadlineLike, type StrengthScorer } from './strengthScorer';
import {
  MID_GAME_SELF, finalWinsOf, forgetRoundScores, midGameRoundsOf, queueFinalBoard, queueFinalBoards, queueKnockedOutFinalBoards, queueMidGameBoard, queueMidGameOpponents, queueOwnBoard, ownRoundWinsOf, roundScoreKey, roundScorer,
  roundScoresSettled, resetRoundScoring,
} from './index';

/**
 * MID GAME STRENGTH, the app's background half (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01: "each round is simulated
 * against 100 random boards of the same round ... how many wins or ties they get for each of the three rounds"). Each
 * seat's round 7, 8 and 9 boards are queued in the background scorer against the Mid Game set; the record reads the
 * round scores when the game ends. The scorer itself is the board strength scorer (`boardStrength.test.ts`): here it
 * is pointed at a cut-down Mid Game set so a test runs a handful of fights.
 */

const midP = loadRoundSets();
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

afterEach(() => resetRoundScoring());

describe('queueing a seat\'s mid game boards', () => {
  it('scores the round 7, 8 and 9 boards and nothing else, as fights won or tied out of 100', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const r6 = { ...boardOf(full, 7, 20), wave: 6 } as BoardSnapshot;
    const r7 = boardOf(full, 7, 20); const r8 = boardOf(full, 8, 21); const r9 = boardOf(full, 9, 22);
    const r10 = { ...boardOf(full, 9, 23), wave: 10 } as BoardSnapshot;
    for (const b of [r6, r7, r8, r9, r10]) queueMidGameBoard(11, MID_GAME_SELF, b);
    expect(scorer.pending(roundScoreKey(11, MID_GAME_SELF))).toBe(3); // rounds 6 and 10 were never queued
    await drain();
    const want = [r7, r8, r9].map((b) => ({ round: b.wave, value: midGameWinsOf(scoreBoard(b, ref), b.wave)! }));
    expect(midGameRoundsOf(11)).toEqual({ [MID_GAME_SELF]: want });
    for (const r of want) { expect(Number.isInteger(r.value)).toBe(true); expect(r.value).toBeGreaterThanOrEqual(0); expect(r.value).toBeLessThanOrEqual(100); }
  });

  it('a round still being fought is absent, so the record gives that seat no number yet', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    queueMidGameBoard(12, 's3', boardOf(full, 7, 30));
    expect(midGameRoundsOf(12)).toEqual({}); // queued, not fought
    await drain();
    expect(midGameRoundsOf(12).s3!.map((r) => r.round)).toEqual([7]);
  });

  it('an empty board is never fought and scores 0', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    queueMidGameBoard(13, MID_GAME_SELF, { ...boardOf(full, 8, 5), minions: [] } as BoardSnapshot);
    expect(scorer.pending(roundScoreKey(13, MID_GAME_SELF))).toBe(0);
    await drain();
    expect(scorer.fightsRun()).toBe(0);
    expect(midGameRoundsOf(13)).toEqual({ [MID_GAME_SELF]: [{ round: 8, value: 0 }] });
  });

  it('the same board offered again is ignored, and seats and games are kept apart', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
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
    expect(roundScoreKey(14, 's1')).not.toBe(roundScoreKey(14, MID_GAME_SELF));
    expect(roundScoreKey(14, 's1')).not.toBe(roundScoreKey(15, 's1'));
  });

  it('a score from another set version is refused', async () => {
    const stub = {
      enqueue: () => {}, enqueueCarried: () => {}, enqueueAt: () => {}, carried: () => new Map(), pending: () => 0, progress: () => ({ done: 0, total: 0 }),
      rush: () => {}, settled: () => Promise.resolve(new Map()), settledBoards: () => Promise.resolve(new Map()), forget: () => {}, fightsRun: () => 0,
      scores: () => new Map<number, StrengthScore>([[7, { raw: 0.5, ref: 'set2-v2', wave: 7, fights: 160 }], [8, { raw: 0.5, ref: ROUND_SETS_VERSION, wave: 8, fights: 100 }]]),
    } satisfies StrengthScorer;
    resetRoundScoring(stub);
    const full = await midP;
    queueMidGameBoard(16, MID_GAME_SELF, boardOf(full, 7, 1));
    queueMidGameBoard(16, MID_GAME_SELF, boardOf(full, 8, 1));
    expect(midGameRoundsOf(16)).toEqual({ [MID_GAME_SELF]: [{ round: 8, value: 50 }] });
  });

  it('settles when the work is done, and forgetting a game drops its work', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    queueMidGameBoard(17, MID_GAME_SELF, boardOf(full, 7, 50));
    queueMidGameBoard(17, 's2', boardOf(full, 9, 51));
    let settled = false;
    const done = roundScoresSettled(17, 60_000).then(() => { settled = true; });
    await drain();
    await done;
    expect(settled).toBe(true);
    expect(Object.keys(midGameRoundsOf(17)).sort()).toEqual([MID_GAME_SELF, 's2'].sort());
    forgetRoundScores(17);
    expect(midGameRoundsOf(17)).toEqual({});
    expect(scorer.scores(roundScoreKey(17, MID_GAME_SELF)).size).toBe(0);
    // A game with nothing queued settles at once.
    await roundScoresSettled(999, 60_000);
  });

  it('the wait at run end is capped: it resolves with the work unfinished', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer } = crankedScorer(ref); // never cranked
    resetRoundScoring(scorer);
    queueMidGameBoard(18, MID_GAME_SELF, boardOf(full, 7, 60));
    await roundScoresSettled(18, 10);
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
    resetRoundScoring(scorer);
    const lobby = createRunLobby(5151, 'brackus');
    const recorded = lobby.seats.slice(1).filter((s) => s.kind === 'snapshot').map((s) => s.id);
    expect(recorded.length).toBeGreaterThan(0);
    queueMidGameOpponents(21, lobby);
    for (const id of recorded) expect(scorer.pending(roundScoreKey(21, id)), id).toBe(3);
    expect(scorer.pending(roundScoreKey(21, MID_GAME_SELF))).toBe(0); // your own boards are queued as you capture them
    queueMidGameOpponents(21, lobby); // again: nothing new
    await drain();
    expect(scorer.fightsRun()).toBe(recorded.length * 3 * 2);
    const rounds = midGameRoundsOf(21);
    for (const id of recorded) expect(rounds[id]!.map((r) => r.round), id).toEqual([7, 8, 9]);
    expect(roundScorer()).toBe(scorer);
  });
});

/**
 * FINAL BOARD STRENGTH, the app's background half (R-RESULTS-STRENGTH-FINAL-01, owner 2026-12-01: the board the recap
 * shows fights 100 random boards of the same round; "Can we do whatever the baord was at 15? Against ither round
 * fifteen" for a game that went past round 15).
 */
describe("queueing a seat's final board", () => {
  it('a board of its own round is one job, and its score is the fights it won or tied', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const b = boardOf(full, 12, 30);
    queueFinalBoard(31, 's4', b, 12);
    expect(scorer.pending(roundScoreKey(31, 's4'))).toBe(1);
    expect(finalWinsOf(31)).toEqual({}); // queued, not fought
    await drain();
    expect(scorer.fightsRun()).toBe(ref.waves['12']!.length);
    expect(finalWinsOf(31)).toEqual({ s4: { round: 12, value: roundWinsOf(scoreBoard(b, ref), 12) } });
    expect(midGameRoundsOf(31)).toEqual({}); // a final board is not a Mid Game round
  });

  it('a round 7 to 9 board already scored for Mid Game is not fought again: the two numbers agree', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const b = boardOf(full, 9, 31);
    queueMidGameBoard(32, MID_GAME_SELF, b);
    queueFinalBoard(32, MID_GAME_SELF, b, 9);
    await drain();
    expect(scorer.fightsRun()).toBe(ref.waves['9']!.length);
    const mid9 = midGameRoundsOf(32)[MID_GAME_SELF]!.find((r) => r.round === 9)!.value;
    expect(finalWinsOf(32)[MID_GAME_SELF]).toEqual({ round: 9, value: mid9 });
  });

  it('a board repeated past its recording is scored once, in the round it was shown, as the table met it', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const b = boardOf(full, 8, 32); // the recording ended on round 8; the seat was still at the table in round 12
    queueFinalBoard(33, 's2', b, 12);
    expect(scorer.pending(roundScoreKey(33, 's2'))).toBe(1); // one job, not one for each of rounds 9 to 12
    await drain();
    expect(scorer.fightsRun()).toBe(ref.waves['12']!.length);
    expect(finalWinsOf(33)).toEqual({ s2: { round: 12, value: winsOfRaw(scoreBoard(b, ref, 12)!.raw) } });
  });

  it('an empty board scores 0 with no fight; a board that cannot be read in that round is refused', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    queueFinalBoard(34, 's1', { ...boardOf(full, 10, 3), minions: [] } as BoardSnapshot, 10);
    queueFinalBoard(34, 's2', boardOf(full, 12, 3), 16); // no set past round 15
    queueFinalBoard(34, 's3', boardOf(full, 12, 3), 11); // a board from AFTER the round asked for
    queueFinalBoard(34, 's4', boardOf(full, 12, 3), 0);
    await drain();
    expect(scorer.fightsRun()).toBe(0);
    expect(finalWinsOf(34)).toEqual({ s1: { round: 10, value: 0 } });
  });

  it('the first board queued for a seat stands', async () => {
    const ref = await small();
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const first = boardOf(full, 11, 5);
    queueFinalBoard(35, 's6', first, 11);
    queueFinalBoard(35, 's6', boardOf(full, 13, 5), 13);
    await drain();
    expect(finalWinsOf(35)).toEqual({ s6: { round: 11, value: roundWinsOf(scoreBoard(first, ref), 11) } });
  });

  it('each of your boards is fought as it is captured, so your final board costs nothing when the game ends', async () => {
    const ref = await small(2);
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const own = [3, 8, 12].map((w) => boardOf(full, w, 44));
    for (const b of own) queueOwnBoard(51, b);
    queueOwnBoard(51, { ...boardOf(full, 15, 44), wave: 16 } as BoardSnapshot); // no set past round 15: never fought
    queueOwnBoard(51, own[1]!); // the same round again: skipped
    await drain();
    expect(scorer.fightsRun()).toBe(3 * 2);
    expect(midGameRoundsOf(51)[MID_GAME_SELF]!.map((r) => r.round)).toEqual([8]); // only round 8 is a Mid Game round
    // The game ends on round 12: the final board is the round 12 board, already scored.
    queueFinalBoards(51, null, own);
    expect(scorer.pending(roundScoreKey(51, MID_GAME_SELF))).toBe(0);
    expect(finalWinsOf(51)[MID_GAME_SELF]).toEqual({ round: 12, value: roundWinsOf(scoreBoard(own[2]!, ref), 12) });
    forgetRoundScores(51);
    expect(scorer.scores(roundScoreKey(51, MID_GAME_SELF)).size).toBe(0);
  });

  it('your own round scores, for the upload: every board that was fought, by round; an empty or unfinished board has none (R-LOBBY-23)', async () => {
    const ref = await small(2);
    const full = await midP;
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const own = [3, 7, 8, 9, 12].map((w) => boardOf(full, w, 44));
    for (const b of own) queueOwnBoard(61, b);
    queueOwnBoard(61, { ...boardOf(full, 10, 44), minions: [] } as BoardSnapshot); // an empty board: never fought
    expect(ownRoundWinsOf(61).size).toBe(0); // nothing is finished yet
    await drain();
    const wins = ownRoundWinsOf(61);
    expect([...wins.keys()].sort((a, b) => a - b)).toEqual([3, 7, 8, 9, 12]);
    for (const b of own) expect(wins.get(b.wave), `round ${b.wave}`).toBe(roundWinsOf(scoreBoard(b, ref), b.wave));
    // Another game, and a forgotten one, have none.
    expect(ownRoundWinsOf(62).size).toBe(0);
    forgetRoundScores(61);
    expect(ownRoundWinsOf(61).size).toBe(0);
  });

  it('under the test runner round scoring is off until a test installs a scorer', async () => {
    const full = await midP;
    resetRoundScoring(); // no scorer installed
    queueOwnBoard(52, boardOf(full, 8, 1));
    queueMidGameBoard(52, 's1', boardOf(full, 8, 2));
    queueFinalBoard(52, 's1', boardOf(full, 12, 2), 12);
    queueFinalBoards(52, null, [boardOf(full, 8, 1)]);
    expect(midGameRoundsOf(52)).toEqual({});
    expect(finalWinsOf(52)).toEqual({});
    expect(ownRoundWinsOf(52).size).toBe(0);
    await roundScoresSettled(52, 60_000); // resolves at once: nothing was queued
    forgetRoundScores(52);
  });

  it('your own final board is the board of your last round, or your round 15 board when you went past round 15', async () => {
    const ref = await small(2);
    const full = await midP;
    const own = (lastRound: number): BoardSnapshot[] => Array.from({ length: lastRound }, (_, i) => ({ ...boardOf(full, Math.min(i + 1, 15), 40), wave: i + 1 } as BoardSnapshot));
    for (const [seed, lastRound, want] of [[36, 12, 12], [37, 15, 15], [38, 17, 15], [39, 3, 3]] as const) {
      const { scorer, drain } = crankedScorer(ref);
      resetRoundScoring(scorer);
      queueFinalBoards(seed, null, own(lastRound));
      await drain();
      expect(scorer.fightsRun(), `a game of ${lastRound} rounds`).toBe(2); // one board, against the 2 boards of its round's set
      expect(finalWinsOf(seed)[MID_GAME_SELF]!.round, `a game of ${lastRound} rounds`).toBe(want);
    }
    // No captured boards (Practice): nothing of yours is queued.
    const { scorer } = crankedScorer(ref);
    resetRoundScoring(scorer);
    queueFinalBoards(40, null, null);
    queueFinalBoards(40, null, []);
    expect(finalWinsOf(40)).toEqual({});
  });

  it("every other seat's shown board is queued from the lobby, and settling and forgetting cover them", async () => {
    const HEROES = ['albus', 'warden', 'indy', 'myra', 'soren', 'nadja', 'cassen'];
    const recorded: BoardSnapshot[] = [];
    for (let a = 0; a < 7; a++) for (let w = 1; w <= 9; w++) {
      recorded.push({
        v: 1, wave: w, heroId: HEROES[a]!, resolve: 30, tier: 3, triples: 0, tribes: ['beast'], threat: 'glass', power: 4,
        minions: [{ cardId: 'alley', attack: 3 + a, health: 2 + w, keywords: [], golden: false }],
        seed: 8300 + a, origin: 'self', author: `F${a}`, setId: 'set2',
      } as unknown as BoardSnapshot);
    }
    registerOpponents(recorded);
    const ref = await small(2);
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const lobby = createRunLobby(6161, 'brackus');
    lobby.round = 12; // your game ended on round 11; every recording ended on round 9 and repeats its last board
    const s1 = lobby.seats.find((s) => s.id === 's1')!;
    s1.alive = false; s1.eliminatedRound = 5; s1.placement = 8;
    const want = finalBoardSeatBoards(lobby);
    expect(want.length).toBeGreaterThan(1);
    expect(want.find((x) => x.seatId === 's1')?.round).toBe(5); // a seat that fell earlier shows its knockout board
    for (const x of want.filter((y) => y.seatId !== 's1')) expect(x.round, x.seatId).toBe(11);
    queueFinalBoards(41, lobby, null);
    queueFinalBoards(41, lobby, null); // again: nothing new
    let settled = false;
    const done = roundScoresSettled(41, 60_000).then(() => { settled = true; });
    await drain();
    await done;
    expect(settled).toBe(true);
    expect(scorer.fightsRun()).toBe(want.length * 2); // one job a seat, even for the boards repeated since round 9
    const got = finalWinsOf(41);
    expect(Object.keys(got).sort()).toEqual(want.map((x) => x.seatId).sort());
    for (const x of want) expect(got[x.seatId]!.round, x.seatId).toBe(x.round);
    forgetRoundScores(41);
    expect(finalWinsOf(41)).toEqual({});
  });

  it('a seat knocked out is queued the round it falls, with the board and round the game end would pick (R-PERF-RUN-END-RECORD-01)', async () => {
    const HEROES = ['albus', 'warden', 'indy', 'myra', 'soren', 'nadja', 'cassen'];
    const recorded: BoardSnapshot[] = [];
    for (let a = 0; a < 7; a++) for (let w = 1; w <= 9; w++) {
      recorded.push({
        v: 1, wave: w, heroId: HEROES[a]!, resolve: 30, tier: 3, triples: 0, tribes: ['beast'], threat: 'glass', power: 4,
        minions: [{ cardId: 'alley', attack: 2 + a, health: 3 + w, keywords: [], golden: false }],
        seed: 8400 + a, origin: 'self', author: `K${a}`, setId: 'set2',
      } as unknown as BoardSnapshot);
    }
    registerOpponents(recorded);
    const ref = await small(2);
    const { scorer, drain } = crankedScorer(ref);
    resetRoundScoring(scorer);
    const lobby = createRunLobby(7171, 'brackus');
    lobby.round = 8; // round 7 just settled
    const s2 = lobby.seats.find((s) => s.id === 's2')!;
    s2.alive = false; s2.eliminatedRound = 7; s2.placement = 8;
    queueKnockedOutFinalBoards(42, lobby);
    queueKnockedOutFinalBoards(42, lobby); // again: nothing new
    expect(scorer.pending(roundScoreKey(42, 's2'))).toBe(1);
    for (const s of lobby.seats.slice(1).filter((x) => x.id !== 's2')) expect(scorer.pending(roundScoreKey(42, s.id)), s.id).toBe(0); // still standing
    await drain();
    expect(finalWinsOf(42).s2).toBeDefined();
    // The game ends on round 11: the knocked-out seat is not read again, the others are queued now, and every seat's
    // number is the one queueing them all at the end gives.
    lobby.round = 12;
    const want = finalBoardSeatBoards(lobby);
    expect(want.find((x) => x.seatId === 's2')?.round).toBe(7);
    const before = scorer.fightsRun();
    queueFinalBoards(42, lobby, null);
    await drain();
    expect(scorer.fightsRun() - before).toBe((want.length - 1) * 2); // s2 was not fought again
    const got = finalWinsOf(42);
    expect(Object.keys(got).sort()).toEqual(want.map((x) => x.seatId).sort());
    for (const x of want) expect(got[x.seatId]!.round, x.seatId).toBe(x.round);
  });
});
