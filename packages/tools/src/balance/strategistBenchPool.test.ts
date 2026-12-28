import { describe, expect, it } from 'vitest';
import { runMixedBenchmark, type MixedBenchmarkResult } from '@game/sim/balance/strategy/benchmark';
import { runMixedBenchmarkPooled } from './strategistBenchPool';

describe('the pooled strategist benchmark', () => {
  it('gives exactly the result of one run over the same seeds, in seed order', async () => {
    const opts = { setId: 'set2' as const, seeds: [100, 101, 102], exploration: 0, maxRounds: 1 };
    const pooled = await runMixedBenchmarkPooled(opts, 2);
    const inOrder = runMixedBenchmark(opts);
    // Only the clock readings and the batch label on each record (its manifest's `seeds`) may differ.
    const untimed = (r: MixedBenchmarkResult): unknown => JSON.parse(JSON.stringify(r, (k, v: unknown) => (/ms$/i.test(k) || k === 'seeds' ? undefined : v)));
    expect(untimed(pooled)).toEqual(untimed(inOrder));
    expect(pooled.records).toHaveLength(3);
  }, 120_000);
});
