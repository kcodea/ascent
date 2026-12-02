import { afterEach, describe, expect, it } from 'vitest';
import type { BoardSnapshot } from '../snapshot';
import { OPPONENT_POOL, registerOpponentRuns } from '../opponents';
import { playableHeroes } from '../heroes';
import { RANK_MEDALS } from '../rank';
import { createRunLobby, resetLobbyDrivers } from './runLobby';
import { playerRunsFrom } from './snapshotSeats';
import { runRoundScoresOf, type RunRoundBoard } from './boardStrength';
import {
  STRENGTH_BANDS, bandSteps, bandVersionLabel, hasRoundCaps, practiceStrengthBand, runInStrengthBand, runJudgedByRoundScores, runUnderHardCaps,
  runUnderRoundCaps, sameBand, widenBand, type RunStrengths, type StrengthBand,
} from './strengthBands';
import { selectRankedDuosTable, type SoloRunCandidate } from '../versus/rankedDuosSeating';

/**
 * THE MEDALS MATCH ON MID GAME STRENGTH AND FINAL BOARD STRENGTH (owner 2026-12-01: "And then we will use these two
 * scores to redo matchmaking ranks bronze through ascendant", then "use this draft"; R-LOBBY-23).
 *
 * The draft: Bronze 40 / 40, Silver 55 / 55, Gold 70 / 70, Platinum 80 / 85, Diamond 90 / 95 (Mid Game cap / Final
 * Board cap), Ascendant no limit, no floor anywhere. A recorded game with a Final Board Strength is judged by those
 * two caps alone; one without keeps the earlier limits.
 */
const HEROES = playableHeroes().map((h) => h.id);
interface Scores { strength?: number; early?: number; late?: number; peak?: number; mid?: number; final?: number }
const run = (author: string, heroId: string, seed: number, s: Scores): BoardSnapshot[] =>
  Array.from({ length: 8 }, (_, i) => ({
    v: 1, wave: i + 1, heroId, resolve: 30, tier: Math.min(6, 1 + Math.floor((i + 1) / 3)), triples: 0, tribes: [], threat: 'glass',
    power: (i + 1) * 10, seed, origin: 'self', author, setId: 'set1', ownerId: `u-${author}`,
    ...(s.strength === undefined ? {} : { runStrength: s.strength }),
    ...(s.early === undefined ? {} : { runStrengthEarly: s.early }),
    ...(s.late === undefined ? {} : { runStrengthLate: s.late }),
    ...(s.peak === undefined ? {} : { runStrengthPeak: s.peak }),
    ...(s.mid === undefined ? {} : { runStrengthMid: s.mid }),
    ...(s.final === undefined ? {} : { runStrengthFinal: s.final }),
    minions: [{ cardId: 'pack', attack: i + 1, health: i + 1, keywords: [], golden: false }],
  } as unknown as BoardSnapshot));

afterEach(() => { OPPONENT_POOL.length = 0; });

const seatedKeys = (seed: number, band: StrengthBand | null): string[] => {
  const lobby = createRunLobby(seed, HEROES[HEROES.length - 1]!, {}, 'set1', band ? { strengthBand: band } : {});
  resetLobbyDrivers(lobby.seats);
  return lobby.seats.filter((x) => x.kind === 'snapshot').map((x) => x.runKey!);
};
/** Ratings that put a run OUTSIDE Bronze's, Silver's and Gold's earlier limits (score 99, peak 99, Run Strength 75),
 *  and ratings deep INSIDE Bronze's. Run Strength stays under 80 so the strong-runs-per-table limit (R-LOBBY-17) is
 *  not in play. */
const OUT = { strength: 75, early: 99, late: 99, peak: 99 };
const IN = { strength: 10, early: 10, late: 10, peak: 40 };

describe('the round score caps on a band', () => {
  it('the owner\'s draft: Bronze 40/40, Silver 55/55, Gold 70/70, Platinum 80/85, Diamond 90/95, Ascendant no limit', () => {
    const caps = RANK_MEDALS.map((m) => [m, STRENGTH_BANDS[m]?.midCap ?? null, STRENGTH_BANDS[m]?.finalCap ?? null]);
    expect(caps).toEqual([['Bronze', 40, 40], ['Silver', 55, 55], ['Gold', 70, 70], ['Platinum', 80, 85], ['Diamond', 90, 95], ['Ascendant', null, null]]);
    expect(STRENGTH_BANDS.Ascendant).toBeNull();
    for (const m of RANK_MEDALS) expect(hasRoundCaps(STRENGTH_BANDS[m]), m).toBe(m !== 'Ascendant');
  });

  it('a game with a Final Board Strength is judged by the two caps alone: at the cap is in, over either is out', () => {
    const bronze = STRENGTH_BANDS.Bronze;
    expect(runInStrengthBand({ ...OUT, mid: 40, final: 40 }, bronze)).toBe(true);  // exactly both caps, however strong the older ratings
    expect(runInStrengthBand({ ...OUT, mid: 0, final: 0 }, bronze)).toBe(true);    // no floor
    expect(runInStrengthBand({ ...IN, mid: 41, final: 40 }, bronze)).toBe(false);  // over the Mid Game cap, however weak the older ratings
    expect(runInStrengthBand({ ...IN, mid: 40, final: 41 }, bronze)).toBe(false);  // over the Final Board cap
    expect(runInStrengthBand({ mid: 12, final: 30 }, bronze)).toBe(true);          // no older ratings at all
    // Platinum and Diamond cap the two numbers differently.
    expect(runInStrengthBand({ mid: 80, final: 85 }, STRENGTH_BANDS.Platinum)).toBe(true);
    expect(runInStrengthBand({ mid: 80, final: 86 }, STRENGTH_BANDS.Platinum)).toBe(false);
    expect(runInStrengthBand({ mid: 81, final: 85 }, STRENGTH_BANDS.Platinum)).toBe(false);
    expect(runInStrengthBand({ mid: 90, final: 95 }, STRENGTH_BANDS.Diamond)).toBe(true);
    expect(runInStrengthBand({ mid: 91, final: 95 }, STRENGTH_BANDS.Diamond)).toBe(false);
    // Ascendant has no band: everything.
    expect(runInStrengthBand({ ...OUT, mid: 100, final: 100 }, STRENGTH_BANDS.Ascendant)).toBe(true);
    // Every medal holds the games of the medal below it.
    for (let i = 1; i < RANK_MEDALS.length; i++) {
      const lower = STRENGTH_BANDS[RANK_MEDALS[i - 1]!]!;
      expect(runInStrengthBand({ mid: lower.midCap!, final: lower.finalCap! }, STRENGTH_BANDS[RANK_MEDALS[i]!]), RANK_MEDALS[i]).toBe(true);
    }
  });

  it('a game that ended before round 9 has no Mid Game Strength and is judged on its Final Board Strength alone', () => {
    expect(runInStrengthBand({ ...OUT, mid: null, final: 40 }, STRENGTH_BANDS.Bronze)).toBe(true);
    expect(runInStrengthBand({ ...OUT, final: 40 }, STRENGTH_BANDS.Bronze)).toBe(true);
    expect(runInStrengthBand({ ...IN, mid: null, final: 41 }, STRENGTH_BANDS.Bronze)).toBe(false);
  });

  it('a game with NO Final Board Strength keeps the earlier limits, exactly as before', () => {
    const bronze = STRENGTH_BANDS.Bronze!;
    const earlier: StrengthBand = { ...bronze };
    delete earlier.midCap;
    delete earlier.finalCap;
    const older: RunStrengths[] = [IN, OUT, { strength: 30, early: 15, late: 90, peak: 80 }, { strength: 41, early: 5, late: 5, peak: 10 }, { strength: 20, early: 20, late: 20, peak: 91 }, {}, { strength: 10 }];
    for (const r of older) {
      expect(runInStrengthBand(r, bronze), JSON.stringify(r)).toBe(runInStrengthBand(r, earlier));
      expect(runInStrengthBand({ ...r, mid: 5 }, bronze), `mid alone: ${JSON.stringify(r)}`).toBe(runInStrengthBand(r, earlier)); // a Mid Game Strength alone judges nothing
      expect(runJudgedByRoundScores(r, bronze)).toBe(false);
    }
    expect(runJudgedByRoundScores({ final: 0 }, bronze)).toBe(true);
    expect(runJudgedByRoundScores({ final: 0 }, earlier)).toBe(false); // a band without round caps never reads the scores
    expect(runInStrengthBand({ ...IN, mid: 100, final: 100 }, earlier)).toBe(true);
  });

  it('the helpers: under the round caps, and under every hard cap', () => {
    const bronze = STRENGTH_BANDS.Bronze;
    expect(runUnderRoundCaps({ mid: 40, final: 40 }, bronze)).toBe(true);
    expect(runUnderRoundCaps({ mid: 41, final: 40 }, bronze)).toBe(false);
    expect(runUnderRoundCaps({ mid: 99 }, bronze)).toBe(true); // not judged: no Final Board Strength
    expect(runUnderRoundCaps({ mid: 99, final: 99 }, null)).toBe(true);
    // The pool fetch's count: the round caps for a game they judge, else the overall and peak caps.
    expect(runUnderHardCaps({ ...OUT, mid: 10, final: 10 }, bronze)).toBe(true);
    expect(runUnderHardCaps({ ...IN, mid: 10, final: 50 }, bronze)).toBe(false);
    expect(runUnderHardCaps({ strength: 41, peak: 10 }, bronze)).toBe(false);
    expect(runUnderHardCaps({ strength: 40, peak: 91 }, bronze)).toBe(false);
    expect(runUnderHardCaps({ strength: 40, peak: 90 }, bronze)).toBe(true);
  });

  it('the caps never widen: every step keeps them, the last step is the caps alone, and a capped band never becomes "no band"', () => {
    for (const medal of ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'] as const) {
      const band = STRENGTH_BANDS[medal]!;
      const steps = bandSteps(band);
      expect(steps.every((s) => s !== null && s.midCap === band.midCap && s.finalCap === band.finalCap), medal).toBe(true);
      expect(steps.at(-1), medal).toMatchObject({ min: 0, max: 100, midCap: band.midCap, finalCap: band.finalCap });
      // A game over a cap is out at every step; one under both is in at every step.
      for (const s of steps) {
        expect(runInStrengthBand({ ...IN, mid: band.midCap! + 1, final: 0 }, s), medal).toBe(false);
        expect(runInStrengthBand({ ...OUT, mid: band.midCap!, final: band.finalCap! }, s), medal).toBe(true);
      }
    }
    // A band of round caps alone is one step, like Platinum's overall cap alone.
    expect(bandSteps({ min: 0, max: 100, midCap: 50, finalCap: 50 })).toEqual([{ min: 0, max: 100, midCap: 50, finalCap: 50 }]);
    expect(widenBand({ min: 20, max: 40, midCap: 50, finalCap: 60 })).toEqual({ min: 10, max: 50, midCap: 50, finalCap: 60 });
  });

  it('the regime stamp names the caps, and two bands that differ only by a round cap are different bands', () => {
    expect(bandVersionLabel(STRENGTH_BANDS.Bronze)).toBe('0-20/e100/c40/p90/m40/f40');
    expect(bandVersionLabel(STRENGTH_BANDS.Platinum)).toBe('0-100/c80/m80/f85');
    expect(bandVersionLabel({ min: 0, max: 100, finalCap: 30 })).toBe('0-100/f30');
    expect(sameBand({ min: 0, max: 20, midCap: 40, finalCap: 40 }, { min: 0, max: 20, midCap: 40, finalCap: 40 })).toBe(true);
    expect(sameBand({ min: 0, max: 20, midCap: 40, finalCap: 40 }, { min: 0, max: 20, midCap: 41, finalCap: 40 })).toBe(false);
    expect(sameBand({ min: 0, max: 20, midCap: 40, finalCap: 40 }, { min: 0, max: 20, midCap: 40 })).toBe(false);
  });

  it('Practice inherits the caps from the medal; All Ranks has no band', () => {
    expect(practiceStrengthBand('bronze')).toEqual(STRENGTH_BANDS.Bronze);
    expect(practiceStrengthBand('platinum')).toMatchObject({ midCap: 80, finalCap: 85 });
    expect(practiceStrengthBand('all')).toBeNull();
  });
});

describe('a recorded game\'s two scores (runRoundScoresOf)', () => {
  const boards = (last: number, wins: (round: number) => number | null, opts: { empty?: number[]; hole?: number[] } = {}): RunRoundBoard[] => {
    const out: RunRoundBoard[] = [];
    for (let round = 1; round <= last; round++) {
      if (opts.hole?.includes(round)) continue;
      const empty = opts.empty?.includes(round) ?? false;
      out.push({ round, minions: empty ? 0 : 3, wins: empty ? null : wins(round) });
    }
    return out;
  };

  it('the owner\'s example: 50, 90 and 100 on rounds 7, 8 and 9 is a Mid Game Strength of 80; the final board is the last one', () => {
    const w = (r: number): number => (r === 7 ? 50 : r === 8 ? 90 : r === 9 ? 100 : r === 12 ? 34 : 1);
    expect(runRoundScoresOf(boards(12, w))).toEqual({ mid: 80, final: 34 });
  });

  it('a game past round 15 is read at its round 15 board', () => {
    expect(runRoundScoresOf(boards(18, (r) => (r === 15 ? 77 : r > 15 ? 2 : 60)))).toEqual({ mid: 60, final: 77 });
    // Rounds past 15 carry no score and are never needed.
    expect(runRoundScoresOf(boards(18, (r) => (r > 15 ? null : 60)))).toEqual({ mid: 60, final: 60 });
  });

  it('a game that ended before round 9 has a Final Board Strength and no Mid Game Strength', () => {
    expect(runRoundScoresOf(boards(7, () => 25))).toEqual({ mid: null, final: 25 });
    expect(runRoundScoresOf(boards(8, (r) => (r === 8 ? 31 : 25)))).toEqual({ mid: null, final: 31 });
    expect(runRoundScoresOf(boards(9, () => 25))).toEqual({ mid: 25, final: 25 });
  });

  it('an empty board scores 0 and needs no score', () => {
    expect(runRoundScoresOf(boards(10, () => 60, { empty: [8] }))).toEqual({ mid: 40, final: 60 });
    expect(runRoundScoresOf(boards(10, () => 60, { empty: [10] }))).toEqual({ mid: 60, final: 0 });
  });

  it('a half-scored game has no scores at all: a missing Mid Game round score or final board score', () => {
    expect(runRoundScoresOf(boards(12, (r) => (r === 8 ? null : 60)))).toEqual({ mid: null, final: null });
    expect(runRoundScoresOf(boards(12, (r) => (r === 12 ? null : 60)))).toEqual({ mid: null, final: null });
    // Rounds the two numbers never read may be unscored.
    expect(runRoundScoresOf(boards(12, (r) => (r <= 6 || r === 10 || r === 11 ? null : 60)))).toEqual({ mid: 60, final: 60 });
    // A value that is not a whole 0..100 is not a score.
    expect(runRoundScoresOf(boards(12, (r) => (r === 12 ? 101 : 60)))).toEqual({ mid: null, final: null });
  });

  it('a hole: no board on a Mid Game round means no Mid Game Strength; no board where the final is read means no scores', () => {
    expect(runRoundScoresOf(boards(12, () => 60, { hole: [8] }))).toEqual({ mid: null, final: 60 });
    expect(runRoundScoresOf(boards(16, () => 60, { hole: [15] }))).toEqual({ mid: null, final: null });
    expect(runRoundScoresOf([])).toEqual({ mid: null, final: null });
  });

  it('the first board of a round is the one that counts, and the average rounds half up', () => {
    const twice: RunRoundBoard[] = [...boards(9, () => 30), { round: 9, minions: 3, wins: 99 }];
    expect(runRoundScoresOf(twice)).toEqual({ mid: 30, final: 30 });
    expect(runRoundScoresOf(boards(9, (r) => (r === 9 ? 41 : 40))).mid).toBe(40); // 40.33
    expect(runRoundScoresOf(boards(9, (r) => (r === 7 ? 40 : 41))).mid).toBe(41); // 40.67
  });
});

describe('the round score caps at the table', () => {
  it('the pool hands a run its two scores', () => {
    registerOpponentRuns([run('A', HEROES[0]!, 1, { ...IN, mid: 33, final: 44 }), run('B', HEROES[1]!, 2, { ...IN, final: 9 }), run('C', HEROES[2]!, 3, IN)]);
    const by = new Map(playerRunsFrom(undefined, undefined, 'set1').map((r) => [r.author, r]));
    expect([by.get('A')!.mid, by.get('A')!.final]).toEqual([33, 44]);
    expect([by.get('B')!.mid, by.get('B')!.final]).toEqual([undefined, 9]);
    expect([by.get('C')!.mid, by.get('C')!.final]).toEqual([undefined, undefined]);
  });

  it('20 games the earlier limits would all seat, 15 of them over a round cap: none of the 15 is ever seated, in any medal that caps', () => {
    for (const medal of ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'] as const) {
      OPPONENT_POOL.length = 0;
      const band = STRENGTH_BANDS[medal]!;
      registerOpponentRuns(Array.from({ length: 20 }, (_, i) =>
        run(`${i < 15 ? 'Strong' : 'Fair'}${i}`, HEROES[i]!, 100 + i, { ...IN, ...(i < 8 ? { mid: band.midCap! + 1, final: 0 } : i < 15 ? { mid: 0, final: band.finalCap! + 1 } : { mid: band.midCap!, final: band.finalCap! }) })));
      for (let seed = 1; seed <= 20; seed++) {
        const keys = seatedKeys(seed, band);
        expect(keys.some((k) => k.startsWith('Strong')), `${medal} seed ${seed}`).toBe(false);
        expect(keys.length, `${medal} seed ${seed}`).toBe(5); // the five fair games; generated seats fill the other two
      }
    }
    // With no band (Ascendant) the same games are seated as ever.
    expect(seatedKeys(1, null).some((k) => k.startsWith('Strong'))).toBe(true);
  });

  it('games far outside the earlier limits but under both round caps fill a Bronze table', () => {
    registerOpponentRuns(Array.from({ length: 7 }, (_, i) => run(`Late${i}`, HEROES[i]!, 300 + i, { ...OUT, mid: 40, final: 40 })));
    expect(seatedKeys(3, STRENGTH_BANDS.Bronze).length).toBe(7);
  });

  it('games with no Mid Game Strength are seated on their final board alone', () => {
    registerOpponentRuns([
      ...Array.from({ length: 7 }, (_, i) => run(`Short${i}`, HEROES[i]!, 400 + i, { ...OUT, final: 12 })),
      ...Array.from({ length: 7 }, (_, i) => run(`ShortStrong${i}`, HEROES[7 + i]!, 420 + i, { ...IN, final: 41 })),
    ]);
    const keys = seatedKeys(5, STRENGTH_BANDS.Bronze);
    expect(keys.length).toBe(7);
    expect(keys.every((k) => k.startsWith('Short') && !k.startsWith('ShortStrong'))).toBe(true);
  });

  it('a pool with and without round scores: each game is judged by its own rule at the same table', () => {
    registerOpponentRuns([
      ...Array.from({ length: 4 }, (_, i) => run(`New${i}`, HEROES[i]!, 500 + i, { ...OUT, mid: 30, final: 30 })),   // in by the round caps
      ...Array.from({ length: 3 }, (_, i) => run(`Old${i}`, HEROES[4 + i]!, 510 + i, IN)),                          // in by the earlier limits
      ...Array.from({ length: 5 }, (_, i) => run(`OldStrong${i}`, HEROES[7 + i]!, 520 + i, OUT)),                   // out by the earlier limits
      ...Array.from({ length: 5 }, (_, i) => run(`NewStrong${i}`, HEROES[12 + i]!, 530 + i, { ...IN, mid: 90, final: 90 })), // out by the round caps
    ]);
    for (let seed = 1; seed <= 15; seed++) {
      const keys = seatedKeys(seed, STRENGTH_BANDS.Bronze);
      expect(keys.some((k) => k.includes('Strong')), `seed ${seed}`).toBe(false);
      expect(keys.length, `seed ${seed}`).toBe(7);
    }
  });

  it('the strong-runs-per-table limit still reads Run Strength: at most two games at 90+ sit at one table, whatever their round scores (R-LOBBY-17)', () => {
    registerOpponentRuns(Array.from({ length: 7 }, (_, i) => run('Peak' + i, HEROES[i]!, 600 + i, { strength: 95, early: 99, late: 99, peak: 99, mid: 10, final: 10 })));
    for (let seed = 1; seed <= 10; seed++) expect(seatedKeys(seed, STRENGTH_BANDS.Bronze).length, 'seed ' + seed).toBe(2);
  });

  it('Ranked Duos: a solo run over a round cap is not seated at a Bronze table; one at the caps is', () => {
    const solo = (key: string, hero: string, s: Scores): SoloRunCandidate => ({ key, ownerId: key, author: key, heroId: hero, ...s });
    const t = selectRankedDuosTable({
      seed: 7, liveHeroes: ['h1', 'h2'], band: STRENGTH_BANDS.Bronze, generatedHeroes: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10'], duoRuns: [],
      soloRuns: [solo('strong1', 'h3', { ...IN, mid: 41, final: 10 }), solo('strong2', 'h4', { ...IN, mid: 10, final: 41 }), solo('ok1', 'h5', { ...OUT, mid: 40, final: 40 }), solo('ok2', 'h6', { ...OUT, final: 5 })],
    });
    const keys = t.teams.flatMap((x) => x.members.map((m) => m.key));
    expect(keys).toEqual(expect.arrayContaining(['ok1', 'ok2']));
    expect(keys.some((k) => k.startsWith('strong'))).toBe(false);
  });
});
