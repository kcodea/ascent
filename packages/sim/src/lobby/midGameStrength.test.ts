import { describe, expect, it } from 'vitest';
import type { BoardSnapshot } from '../snapshot';
import {
  MID_GAME_LAST_ROUND, MID_GAME_REF_BOARDS, MID_GAME_REF_VERSION, MID_GAME_ROUNDS, STRENGTH_REF_VERSION, boardPctAtRound, createStrengthProbe,
  loadMidGameReference, midGameStrengthOf, midGameWinsOf, percentileOf, scoreBoard,
  type StrengthHistogram,
} from './boardStrength';

const board = (over: Partial<BoardSnapshot>): BoardSnapshot => ({ wave: 7, ...over }) as BoardSnapshot;
const hist: StrengthHistogram = {
  '7': [{ raw: 10, count: 5 }, { raw: 20, count: 5 }],
  '8': [{ raw: 10, count: 5 }, { raw: 20, count: 5 }],
  '15': [{ raw: 10, count: 5 }, { raw: 20, count: 5 }],
};

/**
 * MID GAME STRENGTH (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01): "each round is simulated against 100 random boards
 * of the same round. so round 7 against 100 round 7 boards, and so on. the strength will simply be how many wins or
 * ties they get for each of the three rounds and averaged. so if it was like: turn 7 was 50/100, 8 was 90/100 and 9
 * was 100/100, then strength would be an 80"; "a run that does not reach round 9 should not get a mid game strength".
 */
describe('mid game strength', () => {
  const rounds = (...vs: [number, number][]) => vs.map(([round, value]) => ({ round, value }));

  it('reads rounds 7, 8 and 9', () => {
    expect(MID_GAME_ROUNDS).toEqual([7, 8, 9]);
  });

  it("the owner's example: 50, 90 and 100 of 100 is 80", () => {
    expect(midGameStrengthOf(rounds([7, 50], [8, 90], [9, 100]))).toBe(80);
  });

  it('is the plain mean of rounds 7, 8 and 9: each counts the same', () => {
    expect(midGameStrengthOf(rounds([7, 99], [8, 95], [9, 79]))).toBe(91);
    expect(midGameStrengthOf(rounds([7, 10], [8, 20], [9, 90]))).toBe(40);
    // The order the rounds arrive in does not matter.
    expect(midGameStrengthOf(rounds([9, 90], [7, 10], [8, 20]))).toBe(40);
  });

  it('every other round is ignored, however strong or weak', () => {
    const mid = rounds([7, 50], [8, 50], [9, 50]);
    expect(midGameStrengthOf([...rounds([1, 100], [6, 100]), ...mid, ...rounds([10, 1], [15, 1])])).toBe(50);
  });

  it('a run that did not reach round 9 has none: never an average of the mid game rounds it did play', () => {
    expect(MID_GAME_LAST_ROUND).toBe(9);
    expect(midGameStrengthOf(rounds([5, 90], [6, 90], [7, 30]))).toBeNull(); // ended on round 7
    expect(midGameStrengthOf(rounds([7, 30], [8, 60]))).toBeNull(); // ended on round 8
    expect(midGameStrengthOf(rounds([7, 30], [8, 60], [9, 90]))).toBe(60); // reached round 9
  });

  it('a game with no round 7, 8 or 9 has none', () => {
    expect(midGameStrengthOf([])).toBeNull();
    expect(midGameStrengthOf(rounds([1, 80], [6, 80]))).toBeNull();
    expect(midGameStrengthOf(rounds([10, 80], [12, 80]))).toBeNull();
  });

  it('any one of the three rounds missing means none', () => {
    expect(midGameStrengthOf(rounds([8, 60], [9, 90]))).toBeNull();
    expect(midGameStrengthOf(rounds([7, 60], [9, 90]))).toBeNull();
    expect(midGameStrengthOf(rounds([7, 60], [8, 90], [10, 90]))).toBeNull();
  });

  it('a round given twice counts once, and a broken value does not count as a round', () => {
    expect(midGameStrengthOf(rounds([7, 20], [7, 40], [8, 60], [9, 80]))).toBe(60); // 40, 60, 80
    expect(midGameStrengthOf(rounds([7, 20], [7, 40], [8, 60]))).toBeNull(); // two entries for round 7 are still one round
    expect(midGameStrengthOf(rounds([7, Number.NaN], [8, 60], [9, 60]))).toBeNull();
  });

  it('stays inside 0..100, rounds half up, and 0 is a real score', () => {
    expect(midGameStrengthOf(rounds([7, 100], [8, 100], [9, 100]))).toBe(100);
    expect(midGameStrengthOf(rounds([7, 0], [8, 0], [9, 0]))).toBe(0);
    expect(midGameStrengthOf(rounds([7, 1], [8, 1], [9, 2]))).toBe(1); // 1.33
    expect(midGameStrengthOf(rounds([7, 1], [8, 2], [9, 2]))).toBe(2); // 1.67
    expect(midGameStrengthOf(rounds([7, 0], [8, 0], [9, 2]))).toBe(1); // 0.67
    expect(midGameStrengthOf(rounds([7, 50], [8, 50], [9, 51]))).toBe(50); // 50.33
    expect(midGameStrengthOf(rounds([7, 50], [8, 51], [9, 51]))).toBe(51); // 50.67
  });
});

describe('a round score: fights won or tied out of 100', () => {
  const score = (raw: number, wave: number, ref = MID_GAME_REF_VERSION) => ({ raw, ref, wave });

  it('is the win-or-tie count of the 100 fights', () => {
    expect(midGameWinsOf(score(0.5, 7), 7)).toBe(50);
    expect(midGameWinsOf(score(1, 9), 9)).toBe(100);
    expect(midGameWinsOf(score(0, 8), 8)).toBe(0);
    expect(midGameWinsOf(score(0.37, 8), 8)).toBe(37);
  });

  it('is refused for another set version, another round than the board\'s own, or a round outside 7 to 9', () => {
    expect(midGameWinsOf(score(0.5, 7, 'set2-v2'), 7)).toBeNull();
    expect(midGameWinsOf(score(0.5, 7), 8)).toBeNull();
    expect(midGameWinsOf(score(0.5, 9), 10)).toBeNull();
    expect(midGameWinsOf(score(0.5, 6), 6)).toBeNull();
    expect(midGameWinsOf(null, 7)).toBeNull();
    expect(midGameWinsOf(score(Number.NaN, 7), 7)).toBeNull();
  });
});

describe('the Mid Game set the game ships', () => {
  it('is 100 boards for each of rounds 7, 8 and 9, fought once, a tie counting as a win', async () => {
    const ref = await loadMidGameReference();
    expect(ref.version).toBe(MID_GAME_REF_VERSION);
    expect(ref.fightsPerRef).toBe(1);
    expect(ref.drawPoints).toBe(1);
    expect(Object.keys(ref.waves).sort()).toEqual(['7', '8', '9']);
    for (const r of MID_GAME_ROUNDS) {
      const boards = ref.waves[String(r)]!;
      expect(boards).toHaveLength(MID_GAME_REF_BOARDS);
      for (const b of boards) {
        expect(b.wave).toBe(r);
        expect(b.minions.length).toBeGreaterThan(0);
        expect((b as unknown as Record<string, unknown>).author).toBeUndefined(); // no player names ship in the file
        expect((b as unknown as Record<string, unknown>).ownerId).toBeUndefined();
      }
    }
  });

  it('scores a board as a whole number of fights out of 100, the same number every time', async () => {
    const ref = await loadMidGameReference();
    const board = ref.waves['8']![17]!;
    const a = scoreBoard(board, ref)!;
    expect(a.fights).toBe(100);
    expect(a.wave).toBe(8);
    expect(a.ref).toBe(MID_GAME_REF_VERSION);
    const w = midGameWinsOf(a, 8)!;
    expect(Number.isInteger(w)).toBe(true);
    expect(a.raw * 100).toBeCloseTo(w, 6); // every fight is worth 0 or 1: no half points
    expect(scoreBoard(board, ref)).toEqual(a);
    // Sliced work gives the same score as one pass (the background scorer works in slices).
    const probe = createStrengthProbe(board, ref);
    while (!probe.step(7)) { /* keep stepping */ }
    expect(probe.result()).toEqual(a);
  });

  it('a board past round 9 is never scored as a Mid Game round', async () => {
    const ref = await loadMidGameReference();
    const late = { ...ref.waves['9']![0]!, wave: 12 };
    expect(midGameWinsOf(scoreBoard(late, ref), 12)).toBeNull();
  });
});

describe('a tie counts as the reference says', () => {
  it('half a point by default (the v2 reference), a whole point in the Mid Game set, nothing changes for a decided fight', async () => {
    const mid = await loadMidGameReference();
    const boards = mid.waves['7']!;
    let ties = 0;
    let decided = 0;
    // One fight at a time (a set of ONE board), under the three rules. Stop once both kinds of fight were seen.
    for (let i = 0; i < boards.length && (ties === 0 || decided === 0); i++) {
      for (let j = 0; j < 12 && (ties === 0 || decided === 0); j++) {
        const one = { ...mid, waves: { '7': [boards[(i + j + 1) % boards.length]!] } };
        const asWin = scoreBoard(boards[i]!, { ...one, drawPoints: 1 })!.raw;
        const asHalf = scoreBoard(boards[i]!, { ...one, drawPoints: undefined })!.raw;
        const asLoss = scoreBoard(boards[i]!, { ...one, drawPoints: 0 })!.raw;
        if (asWin !== asLoss) { ties++; expect([asWin, asHalf, asLoss]).toEqual([1, 0.5, 0]); }
        else { decided++; expect([0, 1]).toContain(asWin); expect(asHalf).toBe(asWin); }
      }
    }
    expect(ties).toBeGreaterThan(0); // the set does hold drawn fights, so the rule is exercised
    expect(decided).toBeGreaterThan(0);
  });
});

describe("a board's percentile at a round", () => {
  it('a final board at wave >= 15 (no poolCarried) ranks its own poolScore past the last reference round', () => {
    const ps = (wave: number) => ({ ref: STRENGTH_REF_VERSION, raw: 12, wave });
    expect(boardPctAtRound(board({ wave: 16, poolScore: ps(15) }), 18, hist)).toBe(percentileOf(12, hist['15'], true));
    expect(boardPctAtRound(board({ wave: 15, poolScore: ps(15) }), 17, hist)).toBe(percentileOf(12, hist['15'], true));
    // a score from another wave never stands in for the bucket
    expect(boardPctAtRound(board({ wave: 16, poolScore: ps(14) }), 18, hist)).toBeNull();
  });

  it('the carried score still wins over poolScore when present', () => {
    const b = board({
      wave: 7, poolScore: { ref: STRENGTH_REF_VERSION, raw: 1, wave: 15 },
      poolCarried: { ref: STRENGTH_REF_VERSION, rounds: { '15': 10 } },
    });
    expect(boardPctAtRound(b, 18, hist)).toBe(percentileOf(10, hist['15'], true));
  });

  it('carried rounds and the last reference round', () => {
    const b = board({
      poolScore: { ref: STRENGTH_REF_VERSION, raw: 10, wave: 7 },
      poolCarried: { ref: STRENGTH_REF_VERSION, rounds: { '8': 20, '15': 10 } },
    });
    expect(boardPctAtRound(b, 7, hist)).toBe(percentileOf(10, hist['7'], true));
    expect(boardPctAtRound(b, 8, hist)).toBe(percentileOf(20, hist['8'], true));
    expect(boardPctAtRound(b, 18, hist)).toBe(percentileOf(10, hist['15'], true));
    expect(boardPctAtRound(b, 6, hist)).toBeNull();
  });

  it('another reference version is ignored', () => {
    const b = board({ poolScore: { ref: 'set2-v1', raw: 10, wave: 7 } });
    expect(boardPctAtRound(b, 7, hist)).toBeNull();
  });

  it('an empty or missing bucket, a carried ref mismatch or a missing round value is null', () => {
    const carried = (ref: string, rounds: Record<string, number>) =>
      board({ poolCarried: { ref, rounds } });
    expect(boardPctAtRound(carried(STRENGTH_REF_VERSION, { '9': 10 }), 9, hist)).toBeNull();
    expect(boardPctAtRound(carried(STRENGTH_REF_VERSION, { '9': 10 }), 9, { ...hist, '9': [] })).toBeNull();
    expect(boardPctAtRound(carried(STRENGTH_REF_VERSION, { '9': 10 }), 9, { ...hist, '9': [{ raw: 10, count: 0 }] })).toBeNull();
    expect(boardPctAtRound(carried('set2-v1', { '8': 20 }), 8, hist)).toBeNull();
    expect(boardPctAtRound(carried(STRENGTH_REF_VERSION, { '15': 10 }), 8, hist)).toBeNull();
  });
});
