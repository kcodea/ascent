/**
 * `npm run rl:bench` — RL env throughput: lobbies/s and decisions/s for a worker pool, under a time budget.
 *
 *   npm run rl:bench -- --workers 2 --envs 8 --seconds 30 --policy random --mask fast
 *   npm run rl:bench -- --workers 4 --seconds 45 --policy generalist        # every seat the generalist, in-worker
 *
 * `--policy random`: every seat is EXTERNAL — the main thread picks a seeded random legal index per env from the shared
 * masks and steps the whole batch (the trainer's loop, IPC included). `--policy <pilot id>` (greedy / generalist /
 * strategist): every seat is a SeatPilot inside the workers (what a frozen-opponent league or a balance job costs).
 * `--policy random-inproc`: the random policy seated INSIDE the workers (the env's own cost, no batching / IPC).
 * The owner's machine has hard power cuts under sustained parallel load: keep `--workers` ≤ 4 and `--seconds` ≤ 60
 * locally (the CLI refuses more without `--i-know`).
 */
import { makeRng } from '@game/core';
import type { SetId } from '@game/content';
import { ACTION_COUNT, BLOCKS, type MaskMode } from '@game/sim/balance/rl/actions';
import { OBS_SIZE } from '@game/sim/balance/rl/observation';
import { EnvPool } from './pool';
import { META, META_F, type PoolConfig } from './protocol';

const argv = process.argv.slice(2);
const arg = (k: string, d?: string): string | undefined => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const workers = Number(arg('workers', '1'));
const seconds = Number(arg('seconds', '20'));
const policy = arg('policy', 'random')!;
const maskMode = arg('mask', 'fast') as MaskMode;
const setId = arg('set', 'set3') as SetId;
const mode = arg('mode', 'selfPlay') as PoolConfig['mode'];
const envsPerWorker = Number(arg('envs', policy === 'random' ? '8' : '1'));
const maxRounds = arg('max-rounds') ? Number(arg('max-rounds')) : undefined;
if ((workers > 4 || seconds > 60) && !argv.includes('--i-know')) {
  console.error('rl:bench — local runs are capped at 4 workers / 60 s (machine power-cut rule); pass --i-know on a box that can take it');
  process.exit(1);
}

async function main(): Promise<void> {
  const external = policy === 'random';
  const seats = mode === 'pinned' ? [0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const config: PoolConfig = {
    mode, setId, envCount: workers * envsPerWorker, workers, seedBase: 1000, maskMode, ...(maxRounds ? { maxRounds } : {}),
    ...(external ? {} : { inProcess: Object.fromEntries(seats.map((s) => [s, policy === 'random-inproc' ? 'random' : policy])) }),
  };
  const pool = new EnvPool(config);
  const t0 = performance.now();
  let steps = 0, rejected = 0, batches = 0;
  if (external) {
    await pool.reset();
    const rng = makeRng(7);
    const actions = new Int32Array(config.envCount);
    const end = BLOCKS.END_TURN.start;
    while (performance.now() - t0 < seconds * 1000) {
      for (let e = 0; e < config.envCount; e++) {
        const m = pool.maskOf(e);
        // The same random-masked rule as `randomMaskedPolicy` (END_TURN at 15% when anything else is legal).
        let n = 0; for (let i = 0; i < ACTION_COUNT; i++) if (m[i] && i !== end) n++;
        if (n === 0 || (m[end] && rng.next() < 0.15)) { actions[e] = end; continue; }
        let k = rng.int(n);
        for (let i = 0; i < ACTION_COUNT; i++) if (m[i] && i !== end && k-- === 0) { actions[e] = i; break; }
      }
      await pool.step(actions);
      batches++;
      for (let e = 0; e < config.envCount; e++) { if (pool.meta[e * META_F + META.rejected]) rejected++; else steps++; }
    }
  } else {
    await pool.runFor(seconds * 1000);
  }
  const wall = (performance.now() - t0) / 1000;
  await pool.close();
  const eps = pool.episodes;
  const failed = eps.filter((e) => e.failure).length;
  const decisions = eps.reduce((n, e) => n + e.decisions + e.inProcessDecisions, 0);
  const rounds = eps.reduce((n, e) => n + e.rounds, 0);
  const probes = eps.reduce((n, e) => n + e.probes, 0);
  const lobbiesPerSec = eps.length / wall;
  const out = {
    policy, mode, setId, maskMode, workers, envs: config.envCount, seconds: +wall.toFixed(1),
    lobbies: eps.length, failed, lobbiesPerSec: +lobbiesPerSec.toFixed(2),
    decisionsPerSec: Math.round((external ? steps : decisions) / wall),
    msPerLobbyPerWorker: eps.length ? Math.round((wall * 1000 * workers) / eps.length) : null,
    decisionsPerLobby: eps.length ? Math.round(decisions / eps.length) : null,
    roundsPerLobby: eps.length ? +(rounds / eps.length).toFixed(1) : null,
    probesPerDecision: decisions ? +(probes / decisions).toFixed(1) : null,
    ...(external ? { batches, rejectedSteps: rejected, obsFloats: OBS_SIZE, actions: ACTION_COUNT } : {}),
  };
  console.log(JSON.stringify(out));
}

main().catch((e) => { console.error(e); process.exit(1); });
