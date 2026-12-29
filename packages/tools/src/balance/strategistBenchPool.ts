/**
 * The strategist benchmark, one lobby per child process.
 *
 * A lobby is a pure function of its seed, so playing them side by side gives the same numbers as playing them in a
 * row (`strategistBenchPool.test.ts` compares the two). One lobby takes several minutes, and six in a row had grown
 * to the nightly job's whole 45-minute limit.
 *
 * This file is also the child: `fork`ed with a job as its argument, it plays that job and sends the result back.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { poolMixedBenchmarks, runMixedBenchmark, type MixedBenchmarkOptions, type MixedBenchmarkResult } from '@game/sim/balance/strategy/benchmark';

const JOB_FLAG = '--strategist-bench-job';

function runInChild(job: MixedBenchmarkOptions): Promise<MixedBenchmarkResult> {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [JOB_FLAG, JSON.stringify(job)], { execArgv: ['--import', 'tsx'], serialization: 'advanced' });
    let result: MixedBenchmarkResult | undefined;
    child.on('message', (m) => { result = m as MixedBenchmarkResult; });
    child.on('error', reject);
    child.on('exit', (code) => (result && code === 0
      ? resolve(result)
      : reject(new Error(`strategist benchmark child for seeds ${job.seeds.join(',')} exited ${code} ${result ? 'after' : 'without'} a result`))));
  });
}

/** `runMixedBenchmark` with its seeds spread over `workers` processes (default: one per core). */
export async function runMixedBenchmarkPooled(opts: MixedBenchmarkOptions, workers = availableParallelism()): Promise<MixedBenchmarkResult> {
  const t0 = performance.now();
  const parts: MixedBenchmarkResult[] = [];
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < opts.seeds.length) {
      const i = next++;
      parts[i] = await runInChild({ ...opts, seeds: [opts.seeds[i]!] });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(workers, opts.seeds.length)) }, lane));
  return poolMixedBenchmarks(parts, performance.now() - t0);
}

if (process.argv[2] === JOB_FLAG && process.send) {
  const result = runMixedBenchmark(JSON.parse(process.argv[3]!) as MixedBenchmarkOptions);
  process.send(result, () => process.disconnect());
}
