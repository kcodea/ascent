/**
 * RL ENV (Phase 0) — the environment over the REAL lobby (docs/balance-bot-rl-plan.md, Phase 0 items 1-4).
 *
 * `LobbyEnv` is a turn-based multi-agent env (PettingZoo "AEC" style): the lobby runner (`selfPlayLobbySteps` /
 * `pinnedLobbySteps`, the very code `balance:run` runs) yields one seat decision at a time; the env exposes that seat's
 * observation + legal mask and resumes the runner with the action the policy picked. Nothing is re-implemented:
 * recruit actions go through `reduce`, fights through `prepareAndFight` / the shipped `faceOmen` + `resolveCombat`,
 * pairing / ghosts / knockouts / placements through the lobby machinery.
 *
 * Seats can be driven two ways, per seat: by the EXTERNAL policy (the trainer — `step(index)`), or in-process by a
 * `SeatPilot` (`EnvOptions.pilots` — e.g. the generalist as a fixed opponent, or a frozen checkpoint wrapped by
 * `indexPolicyPilot`). In-process seats are answered inside `step` and never surface.
 *
 * Modes:
 *  - `selfPlay`: eight live seats (`selfPlayLobbySteps`). Every externally driven seat surfaces in turn.
 *  - `pinned`: ONE pilot in seat 0 against seven RECORDED player runs (`pinnedLobbySteps`; the held-out benchmark).
 *    The recorded corpus must already be registered (`registerOpponents` — `balance:run` does it from a corpus file;
 *    tests use `fixtures/pinnedCorpus`). A thin corpus fails the lobby, as it does for `balance:run`.
 *
 * REWARD: final placement mapped linearly to [-1, +1] (1st = +1, 8th = -1), delivered when the episode ends
 * (`info.finalRewards`, one per seat; `reward` on the terminal step is the acting seat's). Optional per-round shaping
 * (`shaping` > 0, OFF by default): `shaping × (damage dealt − damage taken) / round loss cap`, accrued per seat and paid
 * on that seat's next step. A failed (censored) lobby ends with reward 0 for everyone and `info.failure`.
 */
import type { SetId } from '@game/content';
import { lossDamageCap } from '../../reducer';
import type { RunState } from '../../state';
import { pinnedLobbySteps } from '../pinnedLobby';
import { answerWithPilot, type DecisionRequest, type DecisionSteps, type PilotReply } from '../seatRunner';
import { selfPlayLobbySteps } from '../selfPlayLobby';
import type { BalanceRecorder, ExperimentIdentity, ExperimentManifest, LobbyRecord, PilotBudget, SeatContext, SeatPilot } from '../types';
import { accepts, ACTION_COUNT, BLOCKS, decodeAction, describeIndex, legalMask, type MaskMode } from './actions';
import { encodeObservation, OBS_SIZE } from './observation';

export const SEATS = 8;

export interface EnvOptions {
  mode: 'selfPlay' | 'pinned';
  setId: SetId;
  seed: number;
  /** Seat 0's hero (self-play: `pinnedHero`; pinned: the pilot's hero). Absent = the runner's own rotation. */
  heroId?: string;
  /** Hero roster the runner rotates through (absent = every playable hero of the set). */
  heroes?: readonly string[];
  /** `exact` (default): masks are reducer-probed — never allow an illegal index, never hide a legal one. `fast`:
   *  structural heuristic masks (≈5x cheaper); the chosen action is probed and a rejected one comes back as
   *  `info.rejected` with no state change and its bit cleared. Can hide a rare legal index (see `legalMask`). */
  maskMode?: MaskMode;
  /** Per-round reward shaping coefficient; 0 / absent = OFF (sparse placement reward only). */
  shaping?: number;
  /** In-process seat drivers (seat index → pilot). Seats not listed surface to the external policy. In `pinned`
   *  mode only seat 0 exists. */
  pilots?: Partial<Record<number, SeatPilot>>;
  maxRounds?: number;
  maxActionsPerTurn?: number;
  fightRules?: 'corrected' | 'shipped';
}

export interface StepResult {
  /** The seat that must act next (or that acted last, when `done`). */
  seat: number;
  obs: Float32Array;
  mask: Uint8Array;
  /** The reward owed to `seat` (shaping accrued since its last step; on the terminal step, its final reward). */
  reward: number;
  done: boolean;
  info: StepInfo;
}

export interface StepInfo {
  round: number;
  /** Fast mask mode: the picked index was rejected by the reducer (no state change; its mask bit is now cleared). */
  rejected?: boolean;
  /** Terminal: placement per seat (index = seat; undefined for a seat with none, e.g. a failed lobby). */
  placements?: (number | undefined)[];
  /** Terminal: the final reward per seat. */
  finalRewards?: number[];
  failure?: string;
  /** Terminal: the runner's full record (the same `LobbyRecord` `balance:run` writes). */
  record?: LobbyRecord;
}

/** Placement 1…8 → [+1 … −1]. */
export const placementReward = (p: number | undefined): number => (p === undefined ? 0 : 1 - (2 * (p - 1)) / (SEATS - 1));

const ENV_IDENTITY: ExperimentIdentity = { schemaVersion: 1, engineRevision: 'rl-env', dirtyDigest: '', contentDigest: '', poolDigest: '', effectDigest: '', manifestDigest: '' };
const NO_BUDGET: PilotBudget = { depth: 1, beam: 1, maxNodes: 1, positionCandidates: 1 };

/** The stand-in pilot an externally driven seat carries (its id rides the records). Never asked to decide. */
const externalPilot = (seat: number): SeatPilot => ({ id: 'rl', decide: () => { throw new Error(`rl env: seat ${seat} is externally driven`); } });

export const seatIndexOf = (ctx: SeatContext): number => Number(ctx.seatId.replace(/^s/, ''));

export function manifestFor(o: EnvOptions): ExperimentManifest {
  return {
    schemaVersion: 1,
    name: `rl-${o.mode}`,
    mode: o.mode === 'pinned' ? 'pinnedLobby' : 'selfPlayLobby',
    setId: o.setId,
    policy: { id: 'rl', budget: NO_BUDGET },
    seeds: { start: o.seed, count: 1 },
    ...(o.mode === 'pinned'
      ? { corpus: { name: 'registered', digest: 'registered' }, fightRules: 'shipped' as const, ...(o.heroId ? { heroes: [o.heroId] } : o.heroes ? { heroes: o.heroes } : {}) }
      : { ...(o.heroId ? { pinnedHero: o.heroId } : {}), ...(o.heroes ? { heroes: o.heroes } : {}), ...(o.fightRules ? { fightRules: o.fightRules } : {}) }),
    ...(o.maxRounds !== undefined ? { maxRounds: o.maxRounds } : {}),
    ...(o.maxActionsPerTurn !== undefined ? { maxActionsPerTurn: o.maxActionsPerTurn } : {}),
  };
}

export class LobbyEnv {
  private steps: DecisionSteps<LobbyRecord> | null = null;
  private req: DecisionRequest | null = null;
  private opts: EnvOptions | null = null;
  private maskCache: Uint8Array | null = null;
  private pending = new Float64Array(SEATS);
  private finished: StepResult | null = null;
  /** Decisions surfaced to the external policy, and answered in-process, this episode. */
  decisions = 0;
  inProcessDecisions = 0;
  probes = 0;

  /** Start an episode; returns the first external decision (or the terminal result if no seat is external). */
  reset(opts: EnvOptions): StepResult {
    this.opts = opts;
    this.pending.fill(0);
    this.finished = null;
    this.decisions = 0; this.inProcessDecisions = 0; this.probes = 0;
    const manifest = manifestFor(opts);
    const pilotOf = (i: number): SeatPilot => opts.pilots?.[i] ?? externalPilot(i);
    const shaping = opts.shaping ?? 0;
    const recorder: BalanceRecorder = {
      onAction() {}, onEffect() {}, onRun() {},
      onRound: (r) => {
        if (shaping <= 0) return;
        const seat = Number(r.seatId.replace(/^s/, ''));
        if (!(seat >= 0 && seat < SEATS)) return;
        this.pending[seat] += (shaping * (r.damageDealt - r.damageTaken)) / Math.max(1, lossDamageCap(r.round));
      },
    };
    this.steps = opts.mode === 'pinned'
      ? pinnedLobbySteps(manifest, opts.seed, pilotOf(0), recorder, ENV_IDENTITY)
      : selfPlayLobbySteps(manifest, opts.seed, pilotOf, recorder, ENV_IDENTITY);
    return this.advance(this.steps.next(undefined as unknown as PilotReply));
  }

  /** The decision the env is waiting on (the live run + the seat's context) — for in-process drivers and tests.
   *  Read-only: never mutate the run. */
  current(): DecisionRequest | null { return this.req; }

  /** The acting seat. */
  get seat(): number { return this.req ? seatIndexOf(this.req.ctx) : -1; }

  observe(out?: Float32Array): Float32Array {
    if (!this.req) return out ?? new Float32Array(OBS_SIZE);
    return encodeObservation(this.req.run, this.req.ctx, out);
  }

  legalMask(): Uint8Array {
    if (!this.req) return new Uint8Array(ACTION_COUNT);
    if (!this.maskCache) {
      const m = legalMask(this.req.run, this.opts?.maskMode ?? 'exact');
      this.probes += m.probes;
      this.maskCache = m.mask;
    }
    return this.maskCache;
  }

  /** Apply `index` for the acting seat. Throws on a masked-out index (a policy bug, never silently ignored). */
  step(index: number): StepResult {
    if (this.finished) return this.finished;
    if (!this.req || !this.steps) throw new Error('rl env: step() before reset()');
    const mask = this.legalMask();
    if (!(index >= 0 && index < ACTION_COUNT) || !mask[index]) throw new Error(`rl env: action ${index} (${index >= 0 && index < ACTION_COUNT ? describeIndex(index) : 'out of range'}) is masked out for seat ${this.seat}`);
    const run = this.req.run;
    const action = decodeAction(run, index);
    if (!action) throw new Error(`rl env: action ${describeIndex(index)} names an empty slot`);
    const endTurn = index === BLOCKS.END_TURN.start;
    if (!endTurn && (this.opts?.maskMode ?? 'exact') === 'fast' && !accepts(run, action)) {
      mask[index] = 0;
      return { ...this.view(0), info: { round: this.req.ctx.round, rejected: true } };
    }
    this.decisions += 1;
    return this.advance(this.steps.next({ action: endTurn ? null : action }));
  }

  private view(reward: number): Omit<StepResult, 'info'> {
    return { seat: this.seat, obs: this.observe(), mask: this.legalMask(), reward, done: false };
  }

  /** Run the generator forward through in-process seats until an external decision (or the end). */
  private advance(r: IteratorResult<DecisionRequest, LobbyRecord>): StepResult {
    const pilots = this.opts?.pilots ?? {};
    while (!r.done) {
      const seat = seatIndexOf(r.value.ctx);
      if (!pilots[seat]) break;
      this.inProcessDecisions += 1;
      r = this.steps!.next(answerWithPilot(r.value));
    }
    this.maskCache = null;
    if (r.done) return this.finish(r.value);
    this.req = r.value;
    const seat = seatIndexOf(r.value.ctx);
    const reward = this.pending[seat]!;
    this.pending[seat] = 0;
    return { ...this.view(reward), info: { round: r.value.ctx.round } };
  }

  private finish(record: LobbyRecord): StepResult {
    const lastSeat = this.req ? seatIndexOf(this.req.ctx) : 0;
    this.req = null;
    const placements: (number | undefined)[] = new Array(SEATS).fill(undefined);
    for (const s of record.seats) { const i = Number(s.seatId.replace(/^s/, '')); if (i >= 0 && i < SEATS) placements[i] = s.placement; }
    const finalRewards = placements.map((p, i) => (record.failure ? 0 : placementReward(p) + this.pending[i]!));
    this.finished = {
      seat: lastSeat, obs: new Float32Array(OBS_SIZE), mask: new Uint8Array(ACTION_COUNT),
      reward: finalRewards[lastSeat] ?? 0, done: true,
      info: { round: record.roundsPlayed, placements, finalRewards, ...(record.failure ? { failure: record.failure } : {}), record },
    };
    return this.finished;
  }
}

/** The single-seat gym view: seat 0 is the learner, every other seat is driven in-process by `opponents`. */
export interface SingleSeatOptions extends Omit<EnvOptions, 'pilots'> {
  /** Seats 1…7 (self-play only): the opponent pilot for each seat. Default: none — then use `LobbyEnv` directly. */
  opponent?: (seat: number) => SeatPilot;
}

export class SingleSeatEnv {
  readonly lobby = new LobbyEnv();
  private last: StepResult | null = null;

  reset(opts: SingleSeatOptions): { obs: Float32Array; mask: Uint8Array; info: StepInfo } {
    const pilots: Partial<Record<number, SeatPilot>> = {};
    if (opts.mode === 'selfPlay') {
      if (!opts.opponent) throw new Error('rl env: a single-seat self-play env needs an opponent pilot for seats 1-7');
      for (let i = 1; i < SEATS; i++) pilots[i] = opts.opponent(i);
    }
    this.last = this.lobby.reset({ ...opts, pilots });
    return { obs: this.last.obs, mask: this.last.mask, info: this.last.info };
  }
  observe(): Float32Array { return this.lobby.observe(); }
  legalMask(): Uint8Array { return this.lobby.legalMask(); }
  step(index: number): { obs: Float32Array; reward: number; done: boolean; info: StepInfo; mask: Uint8Array } {
    const r = this.lobby.step(index);
    this.last = r;
    // The episode is seat 0's: its terminal reward is seat 0's final reward whoever acted last.
    const reward = r.done ? (r.info.finalRewards?.[0] ?? 0) : r.reward;
    return { obs: r.obs, reward, done: r.done, info: r.info, mask: r.mask };
  }
}

export type { RunState };
