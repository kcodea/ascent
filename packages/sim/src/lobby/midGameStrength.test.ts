import { describe, expect, it } from 'vitest';
import type { BoardSnapshot } from '../snapshot';
import {
  MID_GAME_LAST_ROUND, MID_GAME_ROUNDS, STRENGTH_REF_VERSION, boardPctAtRound, midGameStrengthOf, percentileOf,
  type StrengthHistogram,
} from './boardStrength';

const board = (over: Partial<BoardSnapshot>): BoardSnapshot => ({ wave: 7, ...over }) as BoardSnapshot;
const hist: StrengthHistogram = {
  '7': [{ raw: 10, count: 5 }, { raw: 20, count: 5 }],
  '8': [{ raw: 10, count: 5 }, { raw: 20, count: 5 }],
  '15': [{ raw: 10, count: 5 }, { raw: 20, count: 5 }],
};

/**
 * MID GAME STRENGTH (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01: "Lets instead call it Mid game strength and have it
 * equally weighed between turns 7 8 and 9"; "a run that does not reach round 9 should not get a mid game strength").
 */
describe('mid game strength', () => {
  const rounds = (...vs: [number, number][]) => vs.map(([round, value]) => ({ round, value }));

  it('reads rounds 7, 8 and 9', () => {
    expect(MID_GAME_ROUNDS).toEqual([7, 8, 9]);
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

  it('stays inside 1..100 and rounds to a whole number', () => {
    expect(midGameStrengthOf(rounds([7, 100], [8, 100], [9, 100]))).toBe(100);
    expect(midGameStrengthOf(rounds([7, 1], [8, 1], [9, 1]))).toBe(1);
    expect(midGameStrengthOf(rounds([7, 1], [8, 1], [9, 2]))).toBe(1); // 1.33
    expect(midGameStrengthOf(rounds([7, 1], [8, 2], [9, 2]))).toBe(2); // 1.67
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
