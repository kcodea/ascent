import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fillThinRound, pickReferenceIndices, referenceBuckets, withStrengthSet } from './refPick.lib';

const count = (xs: (string | null)[], picks: number[], who: string): number => picks.filter((i) => xs[i] === who).length;

describe('pickReferenceIndices', () => {
  it('picks 40 across the whole range with extra weight in the top 20%', () => {
    const owners = [...Array(200)].map((_, i) => `p${i}`);
    const picks = pickReferenceIndices(owners);
    expect(picks).toHaveLength(40);
    expect(new Set(picks).size).toBe(40);
    expect(picks[0]).toBe(0);
    expect(picks[39]).toBe(199);
    expect(picks.filter((i) => i >= 160).length).toBeGreaterThanOrEqual(17);
  });
  it('never takes more than 10 from one player', () => {
    const owners = [...Array(200)].map((_, i) => ['a', 'b', 'c', 'd'][i % 4]!);
    const picks = pickReferenceIndices(owners);
    expect(picks).toHaveLength(40);
    for (const who of ['a', 'b', 'c', 'd']) expect(count(owners, picks, who)).toBe(10);
  });
  it('does not cap boards with no owner, and returns everything when there are 40 or fewer', () => {
    expect(pickReferenceIndices([...Array(100)].map(() => null))).toHaveLength(40);
    expect(pickReferenceIndices([...Array(12)].map(() => 'a'))).toEqual([...Array(12)].map((_, i) => i));
  });
});

describe('referenceBuckets', () => {
  it('a round needs 40 real boards to stand alone; thin rounds merge into the last one', () => {
    const live = new Map([...[...Array(15)].map((_, i) => [i + 1, 200] as const), [16, 50] as const, [17, 12] as const, [18, 4] as const]);
    expect(referenceBuckets(live)).toEqual([...Array(16)].map((_, i) => i + 1));
    expect(referenceBuckets(new Map([[1, 200], [2, 39], [3, 200]]))).toEqual([1, 3]);
    expect(referenceBuckets(new Map([[1, 200], [2, 39], [3, 12]]))).toEqual([1]);
  });
});

describe('a location with few games (R-SEASON-05)', () => {
  const games = [{ key: 'a', lastRound: 8 }, { key: 'b', lastRound: 12 }, { key: 'c', lastRound: 14 }, { key: 'd', lastRound: 15 }, { key: 'e', lastRound: 12 }];
  it('a thin round takes the final boards of games that ended before it, the latest first', () => {
    expect(fillThinRound(games, 15, 1, 4)).toEqual(['c', 'b', 'e']);
    expect(fillThinRound(games, 15, 1)).toEqual(['c', 'b', 'e', 'a']);
    expect(fillThinRound(games, 9, 4, 10)).toEqual(['a']);
  });
  it('a round with enough boards takes none', () => expect(fillThinRound(games, 15, 10)).toEqual([]));
  it('the real strengthSets.ts still has its marks, and a location goes in above them', () => {
    const src = readFileSync(join(__dirname, '../../../sim/src/lobby/strengthSets.ts'), 'utf8').replace(/\r\n/g, '\n');
    const out = withStrengthSet(src, 'setX', 'setX-v1', 'setX-rounds-v1', { ref: 'r.json', rounds: 's.json' });
    expect(out).toContain("  setX: { version: 'setX-v1', rounds: 'setX-rounds-v1' },\n  // next-set\n");
    expect(out).toContain("  setX: { ref: () => import('./r.json'), rounds: () => import('./s.json') },\n  // next-files\n");
    expect(() => withStrengthSet('nothing', 'a', 'b', 'c', { ref: '', rounds: '' })).toThrow(/next-set/);
  });
});
