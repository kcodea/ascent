/**
 * RL ENV POOL — many `LobbyEnv`s over worker threads, stepped in BATCHES through shared memory (layout + protocol in
 * `protocol.ts`). The trainer-facing surface: `reset()`, `step(actions)`, the shared `obs` / `masks` / `meta` views,
 * and the finished-episode records.
 */
import { Worker } from 'node:worker_threads';
import { ACTION_COUNT } from '@game/sim/balance/rl/actions';
import { OBS_SIZE } from '@game/sim/balance/rl/observation';
import { META_F, type EpisodeStats, type PoolConfig, type WorkerCommand, type WorkerInit } from './protocol';

export class EnvPool {
  readonly obs: Float32Array;
  readonly masks: Uint8Array;
  readonly meta: Float64Array;
  readonly episodes: EpisodeStats[] = [];
  private readonly workers: Worker[] = [];
  private readonly sab: { obs: SharedArrayBuffer; masks: SharedArrayBuffer; meta: SharedArrayBuffer };

  constructor(readonly config: PoolConfig) {
    const n = config.envCount;
    this.sab = {
      obs: new SharedArrayBuffer(n * OBS_SIZE * 4),
      masks: new SharedArrayBuffer(n * ACTION_COUNT),
      meta: new SharedArrayBuffer(n * META_F * 8),
    };
    this.obs = new Float32Array(this.sab.obs);
    this.masks = new Uint8Array(this.sab.masks);
    this.meta = new Float64Array(this.sab.meta);
    const w = Math.max(1, Math.min(config.workers, n));
    for (let i = 0; i < w; i++) {
      const envIds = Array.from({ length: n }, (_, k) => k).filter((k) => k % w === i);
      const init: WorkerInit = { config, envIds, ...this.sab };
      // The worker is TypeScript: load it through the same `tsx` loader this process runs under.
      this.workers.push(new Worker(new URL('./worker.ts', import.meta.url), { workerData: init, execArgv: ['--import', 'tsx'] }));
    }
  }

  private broadcast(cmd: WorkerCommand): Promise<void> {
    return Promise.all(this.workers.map((w) => new Promise<void>((resolve, reject) => {
      const onMsg = (m: { op: string; episodes: EpisodeStats[] }): void => { cleanup(); this.episodes.push(...m.episodes); resolve(); };
      const onErr = (e: Error): void => { cleanup(); reject(e); };
      const cleanup = (): void => { w.off('message', onMsg); w.off('error', onErr); };
      w.on('message', onMsg); w.on('error', onErr);
      w.postMessage(cmd);
    }))).then(() => undefined);
  }

  reset(): Promise<void> { return this.broadcast({ op: 'reset' }); }
  /** One action index per env (index = env id). */
  step(actions: Int32Array | number[]): Promise<void> { return this.broadcast({ op: 'step', actions: Array.from(actions) }); }
  /** In-process-only configs: play `count` whole lobbies per env. */
  runEpisodes(count: number): Promise<void> { return this.broadcast({ op: 'runEpisodes', count }); }
  /** In-process-only configs: every worker plays whole lobbies independently until `ms` elapse (no batch barrier). */
  runFor(ms: number): Promise<void> { return this.broadcast({ op: 'runFor', ms }); }

  obsOf(env: number): Float32Array { return this.obs.subarray(env * OBS_SIZE, (env + 1) * OBS_SIZE); }
  maskOf(env: number): Uint8Array { return this.masks.subarray(env * ACTION_COUNT, (env + 1) * ACTION_COUNT); }
  metaOf(env: number): Float64Array { return this.meta.subarray(env * META_F, (env + 1) * META_F); }

  async close(): Promise<void> { await Promise.all(this.workers.map((w) => w.terminate())); }
}
