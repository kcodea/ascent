import { describe, it, expect } from 'vitest';
import { liveRunsOf, storedRoundOf, storedScoreOf, LIVE_CACHE_ERROR, type LivePool, type LiveRun } from './livePool';

describe('storedRoundOf: the round score a board row holds (R-LOBBY-23, R-STRENGTH-RESCORE-01)', () => {
  it('reads a count PostgREST sent as text, and an unscored row as nulls', () => {
    expect(storedRoundOf({ round_wins: '37', round_ref: 'set2-rounds-v1' })).toEqual({ wins: 37, ref: 'set2-rounds-v1' });
    expect(storedRoundOf({ round_wins: 0, round_ref: 'set2-rounds-v1' })).toEqual({ wins: 0, ref: 'set2-rounds-v1' });
    expect(storedRoundOf({ round_wins: null, round_ref: null })).toEqual({ wins: null, ref: null });
  });
});

describe('storedScoreOf: the score a board row holds, as the re-score compares it (R-STRENGTH-RESCORE-01)', () => {
  it('reads numbers PostgREST sent as text, and the carried map', () => {
    expect(storedScoreOf({ strength_raw: '0.2313', strength_ref: 'set2-v2', strength_wave: 10, strength_carried: { ref: 'set2-v2', rounds: { '11': '0.0469', '12': 0.0156 } } }))
      .toEqual({ raw: 0.2313, ref: 'set2-v2', wave: 10, carried: { ref: 'set2-v2', rounds: { '11': 0.0469, '12': 0.0156 } } });
  });
  it('an unscored row is all nulls, and a carried value without a version is no carried score', () => {
    expect(storedScoreOf({ strength_raw: null, strength_ref: null, strength_wave: null, strength_carried: null })).toEqual({ raw: null, ref: null, wave: null, carried: null });
    expect(storedScoreOf({ strength_raw: 0, strength_ref: 'set2-v2', strength_wave: 3, strength_carried: { rounds: { '4': 0.1 } } }).carried).toBeNull();
    expect(storedScoreOf({ strength_raw: 0, strength_ref: 'set2-v2', strength_wave: 3, strength_carried: null }).raw).toBe(0);
  });
});

const run = (key: string, over: Partial<LiveRun> = {}): LiveRun =>
  ({ key, author: key, userId: null, setId: 'set2', patchPrefix: '', eligible: true, live: true, boards: [], ...over });

describe('liveRunsOf', () => {
  it('keeps eligible live runs of the set, in order', () => {
    const pool: LivePool = { fetchedAt: '', runs: [run('a'), run('b', { live: false }), run('c', { eligible: false }), run('d', { setId: 'set1' }), run('e')] };
    expect(liveRunsOf(pool, 'set2').map((r) => r.key)).toEqual(['a', 'e']);
  });
  it('refuses a cache fetched before the live flag existed', () => {
    const old = { fetchedAt: '', runs: [{ ...run('a'), live: undefined }] } as unknown as LivePool;
    expect(() => liveRunsOf(old, 'set2')).toThrow(LIVE_CACHE_ERROR);
  });
});
