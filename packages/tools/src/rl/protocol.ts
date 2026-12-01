/**
 * RL ENV POOL + TRAINER BRIDGE — the shared protocol (docs/rl-env.md "The trainer bridge").
 *
 * POOL (in-process, Node): `EnvPool` holds `envCount` environments sharded over `workers` worker threads. Results live
 * in three SharedArrayBuffers, one row per env:
 *   obs   Float32 [envCount × OBS_SIZE]     the acting seat's observation (`observation.ts`, OBS_VERSION)
 *   masks Uint8   [envCount × ACTION_COUNT] its legal mask (`actions.ts`, ACTION_SPACE_VERSION)
 *   meta  Float64 [envCount × META_F]       seat, reward, done, round, rejected, seed
 * A step sends one action index per env; workers write the next decision in place. When an env's episode ends, its row
 * already holds the NEXT episode's first decision (auto-reset), `done` = 1 and `reward` = the finishing seat's final
 * reward; the full per-seat result arrives as an `EpisodeStats` record.
 *
 * BRIDGE (out-of-process, stdio — `bridge.ts`): the same pool behind a length-prefixed binary framing a Python trainer
 * reads with `struct` + `numpy.frombuffer`:
 *   request  = u32le(len) + UTF-8 JSON  {"op": "hello" | "reset" | "step" | "close", "actions": [i32 …]}
 *   response = u32le(len) + UTF-8 JSON header, then (for reset / step) u32le(len) + payload bytes
 *              payload = obs (Float32 envCount×OBS_SIZE) ++ masks (Uint8 envCount×ACTION_COUNT) ++ meta (Float64 envCount×META_F)
 * `hello` answers the schema (sizes, versions, block layout, vocab sizes) so the trainer never hardcodes a number.
 */
import type { SetId } from '@game/content';
import type { MaskMode } from '@game/sim/balance/rl/actions';

export const PROTOCOL_VERSION = 1;

/** meta row: [seat, reward, done, round, rejected, seed, reserved, reserved]. */
export const META_F = 8;
export const META = { seat: 0, reward: 1, done: 2, round: 3, rejected: 4, seed: 5 } as const;

export interface PoolConfig {
  mode: 'selfPlay' | 'pinned';
  setId: SetId;
  envCount: number;
  workers: number;
  seedBase: number;
  maskMode?: MaskMode;
  shaping?: number;
  heroId?: string;
  maxRounds?: number;
  /** Seats driven INSIDE the workers (seat → pilot id: `random`, `greedy`, `generalist`, `strategist`, …). Every other
   *  seat surfaces to the external policy. Self-play single-learner = { 1…7: '<opponent>' }. */
  inProcess?: Record<number, string>;
  /** Pinned mode: a `balance:corpus` file to register (absent = the small test fixture corpus, set 2). */
  corpusFile?: string;
}

export interface WorkerInit {
  config: PoolConfig;
  envIds: number[];
  obs: SharedArrayBuffer;
  masks: SharedArrayBuffer;
  meta: SharedArrayBuffer;
}

export type WorkerCommand =
  | { op: 'reset' }
  | { op: 'step'; actions: Int32Array | number[] }
  | { op: 'runEpisodes'; count: number }
  | { op: 'runFor'; ms: number };

/** One finished lobby. `finalRewards` / `placements` are per seat (index = seat). */
export interface EpisodeStats {
  env: number;
  seed: number;
  rounds: number;
  placements: (number | undefined)[];
  finalRewards: number[];
  /** Decisions answered by the external policy / in-process pilots, and reducer probes the masks cost. */
  decisions: number;
  inProcessDecisions: number;
  probes: number;
  failure?: string;
}
