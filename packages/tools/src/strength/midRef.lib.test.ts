import { describe, expect, it } from 'vitest';
import { drawRandomKeys, hashOf, midRefSeed, shareOfTopOwner } from './midRef.lib';

/**
 * THE MID GAME SET IS 100 RANDOM BOARDS PER ROUND, DRAWN ONCE (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01: "each
 * round is simulated against 100 random boards of the same round").
 */
const keys = (n: number): string[] => Array.from({ length: n }, (_, i) => `run${String(i).padStart(3, '0')}|7`);

describe('drawing the mid game set', () => {
  it('draws exactly the asked number, with no board twice, all from the candidates', () => {
    const all = keys(250);
    const got = drawRandomKeys(all, 100, 1234);
    expect(got).toHaveLength(100);
    expect(new Set(got).size).toBe(100);
    for (const k of got) expect(all).toContain(k);
  });

  it('is the same draw every time, whatever order the candidates arrive in', () => {
    const all = keys(250);
    const a = drawRandomKeys(all, 100, 1234);
    expect(drawRandomKeys(all, 100, 1234)).toEqual(a);
    expect(drawRandomKeys([...all].reverse(), 100, 1234)).toEqual(a);
    expect(drawRandomKeys([...all, ...all], 100, 1234)).toEqual(a); // a repeated key is one candidate
  });

  it('another seed draws other boards', () => {
    const all = keys(250);
    expect(drawRandomKeys(all, 100, 1)).not.toEqual(drawRandomKeys(all, 100, 2));
    expect(midRefSeed('set2-mid-v1', 7)).not.toBe(midRefSeed('set2-mid-v1', 8));
    expect(midRefSeed('set2-mid-v1', 7)).not.toBe(midRefSeed('set2-mid-v2', 7));
    expect(midRefSeed('set2-mid-v1', 7)).toBe(hashOf('set2-mid-v1|round 7'));
  });

  it('fewer candidates than asked returns them all', () => {
    expect(drawRandomKeys(keys(40), 100, 9).sort()).toEqual(keys(40));
    expect(drawRandomKeys([], 100, 9)).toEqual([]);
  });

  it('is uniform: over many seeds every candidate is drawn about equally often', () => {
    const all = keys(20);
    const hits = new Map<string, number>(all.map((k) => [k, 0]));
    const draws = 4000;
    for (let s = 0; s < draws; s++) for (const k of drawRandomKeys(all, 5, s * 7919 + 1)) hits.set(k, hits.get(k)! + 1);
    // Each of 20 candidates expects 5/20 of 4000 = 1000 draws.
    for (const [k, n] of hits) expect(n, k).toBeGreaterThan(850);
    for (const [k, n] of hits) expect(n, k).toBeLessThan(1150);
  });

  it('reports how much of a set one player holds', () => {
    expect(shareOfTopOwner(['a', 'a', 'b', null])).toEqual({ top: 0.5, distinct: 3 });
    expect(shareOfTopOwner([])).toEqual({ top: 0, distinct: 0 });
  });
});
