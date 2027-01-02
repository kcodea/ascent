import { describe, expect, it } from 'vitest';
import { initialProfile, lineForRating, STARTING_RATING } from './playerRating';

describe('player rating — Line bands', () => {
  it('maps rating to the raw Line band', () => {
    expect(lineForRating(0)).toBe(7);
    expect(lineForRating(799)).toBe(7);
    expect(lineForRating(800)).toBe(8);
    expect(lineForRating(1199)).toBe(8);
    expect(lineForRating(1200)).toBe(9);
    expect(lineForRating(1599)).toBe(9);
    expect(lineForRating(1600)).toBe(10);
    expect(lineForRating(2000)).toBe(11);
    expect(lineForRating(2400)).toBe(12);
    expect(lineForRating(9999)).toBe(12);
  });

  it('starts a new player at rating 0 / Line 7 (bottom of the ladder)', () => {
    const p = initialProfile();
    expect(p.rating).toBe(STARTING_RATING);
    expect(p.rating).toBe(0);
    expect(p.currentLine).toBe(7);
    expect(p.highestRating).toBe(0);
    expect(p.highestLine).toBe(7);
  });
});
