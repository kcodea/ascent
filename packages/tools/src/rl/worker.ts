/**
 * RL ENV POOL — one worker thread. Owns a slice of the pool's environments and steps them on command, writing every
 * observation / mask / scalar straight into the pool's SHARED buffers (no copies cross the thread boundary; a step
 * message carries only the action indices). See `pool.ts` for the layout and the protocol.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { registerOpponents } from '@game/sim';
import { ACTION_COUNT } from '@game/sim/balance/rl/actions';
import { LobbyEnv, type EnvOptions, type StepResult } from '@game/sim/balance/rl/env';
import { OBS_SIZE } from '@game/sim/balance/rl/observation';
import { indexPolicyPilot, randomMaskedPolicy } from '@game/sim/balance/rl/policies';
import { pilotFor } from '@game/sim/balance/pilots';
import { PINNED_FIXTURE_SHUFFLED } from '@game/sim/balance/fixtures/pinnedCorpus';
import type { SeatPilot } from '@game/sim/balance/types';
import type { EpisodeStats, PoolConfig, WorkerCommand, WorkerInit } from './protocol';
import { META_F } from './protocol';

const init = workerData as WorkerInit;
const cfg: PoolConfig = init.config;
const obs = new Float32Array(init.obs);
const masks = new Uint8Array(init.masks);
const meta = new Float64Array(init.meta);

if (cfg.mode === 'pinned') {
  // The recorded corpus the seven other seats are filled from: a `balance:corpus` file, or the test fixture.
  if (cfg.corpusFile) registerOpponents((JSON.parse(readFileSync(cfg.corpusFile, 'utf8')) as { boards: Parameters<typeof registerOpponents>[0] }).boards);
  else registerOpponents(PINNED_FIXTURE_SHUFFLED);
}

/** In-process seat drivers by name (seats NOT listed in `cfg.inProcess` surface to the external policy). */
function pilotNamed(name: string, seat: number, seed: number): SeatPilot {
  if (name === 'random') return indexPolicyPilot('random', randomMaskedPolicy(seed * 31 + seat), seat, cfg.maskMode ?? 'exact');
  return pilotFor(name, { depth: 1, beam: 1, maxNodes: 40, positionCandidates: 2 });
}

interface Slot { id: number; env: LobbyEnv; episode: number; seed: number }
const slots: Slot[] = init.envIds.map((id) => ({ id, env: new LobbyEnv(), episode: 0, seed: 0 }));
const finished: EpisodeStats[] = [];

function optionsFor(slot: Slot): EnvOptions {
  // Seeds are a pure function of (base, env id, episode): a pool run is reproducible env by env.
  slot.seed = cfg.seedBase + slot.id + slot.episode * cfg.envCount;
  const pilots: Partial<Record<number, SeatPilot>> = {};
  for (const [seat, name] of Object.entries(cfg.inProcess ?? {})) pilots[Number(seat)] = pilotNamed(name, Number(seat), slot.seed);
  return {
    mode: cfg.mode, setId: cfg.setId, seed: slot.seed, maskMode: cfg.maskMode ?? 'exact', shaping: cfg.shaping ?? 0, pilots,
    ...(cfg.heroId ? { heroId: cfg.heroId } : {}), ...(cfg.maxRounds ? { maxRounds: cfg.maxRounds } : {}),
  };
}

function write(slot: Slot, r: StepResult, reward: number, done: boolean, rejected: boolean): void {
  obs.set(r.obs, slot.id * OBS_SIZE);
  masks.set(r.mask, slot.id * ACTION_COUNT);
  const m = slot.id * META_F;
  meta[m] = r.seat; meta[m + 1] = reward; meta[m + 2] = done ? 1 : 0; meta[m + 3] = r.info.round; meta[m + 4] = rejected ? 1 : 0;
  meta[m + 5] = slot.seed;
}

/** Reset. On auto-reset after an episode ends the slot's buffers hold the NEW episode's first decision (gym vector-env
 *  style) while `done` + the finished episode's terminal reward ride the meta row. */
function begin(slot: Slot, terminal?: StepResult): void {
  const r = slot.env.reset(optionsFor(slot));
  if (r.done) throw new Error('rl pool: an episode surfaced no external decision — use runEpisodes for in-process-only configs');
  write(slot, r, terminal?.reward ?? 0, !!terminal, false);
}

function record(slot: Slot, r: StepResult): void {
  finished.push({
    env: slot.id, seed: slot.seed, rounds: r.info.round, placements: r.info.placements ?? [], finalRewards: r.info.finalRewards ?? [],
    decisions: slot.env.decisions, inProcessDecisions: slot.env.inProcessDecisions, probes: slot.env.probes,
    ...(r.info.failure ? { failure: r.info.failure } : {}),
  });
}

parentPort!.on('message', (cmd: WorkerCommand) => {
  if (cmd.op === 'reset') {
    for (const s of slots) { s.episode = 0; begin(s); }
  } else if (cmd.op === 'step') {
    for (const s of slots) {
      const a = cmd.actions[s.id]!;
      const r = s.env.step(a);
      if (r.info.rejected) { write(s, r, 0, false, true); continue; }
      if (r.done) { record(s, r); s.episode += 1; begin(s, r); continue; }
      write(s, r, r.reward, false, false);
    }
  } else if (cmd.op === 'runFor') {
    // In-process only: play whole lobbies, round-robin over the slots, until the deadline (no batch barrier).
    const deadline = performance.now() + cmd.ms;
    for (let k = 0; performance.now() < deadline; k++) {
      const s = slots[k % slots.length]!;
      const r = s.env.reset(optionsFor(s));
      if (!r.done) throw new Error('rl pool: runFor needs every seat driven in-process');
      record(s, r); s.episode += 1;
    }
  } else if (cmd.op === 'runEpisodes') {
    // In-process only (every seat driven inside the worker): play `count` whole lobbies per slot, report stats.
    for (let n = 0; n < cmd.count; n++) for (const s of slots) {
      const r = s.env.reset(optionsFor(s));
      if (!r.done) throw new Error('rl pool: runEpisodes needs every seat driven in-process');
      record(s, r); s.episode += 1;
    }
  }
  const out = finished.splice(0);
  parentPort!.postMessage({ op: 'ok', episodes: out });
});

