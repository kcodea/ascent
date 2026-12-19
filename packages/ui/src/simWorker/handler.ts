/**
 * THE BRAIN OF THE SIM WORKER (perf pass 2026-11-18, R-PERF-SIM-WORKER-01): a plain function of messages, with no
 * Worker global in it, so the parity test runs it directly in Node.
 *
 * It runs the SAME pure probes the main thread used to run in idle slices (`createOddsProbe`,
 * `createStrengthProbe`), with the same seeds, so every result is byte-identical to the one-shot functions
 * (`computeCombatOdds`, `scoreBoard`). Pinned in `handler.test.ts`.
 *
 * A worker cannot be interrupted while it computes, so the work is cut into short chunks with a yield in between:
 * that is what lets a `cancel` (a new fight began, the run ended) get in. The odds go first (the player reads them);
 * boards are scored in the order they were asked for.
 */
import { createOddsProbe, createStrengthProbe, strengthSetOf, type StrengthSetId, type OddsProbe, type StrengthProbe, type StrengthReference } from '@game/sim';
import type { SimWorkerReply, SimWorkerRequest } from './protocol';

/** The longest one chunk computes before it yields to the message queue (ms). */
export const SIM_WORKER_CHUNK_MS = 8;
/** A board's progress is posted at most this often (ms): the end screen's bar reads it ten times a second. */
export const SIM_WORKER_PROGRESS_MS = 50;

export interface SimWorkerHandlerDeps {
  post(reply: SimWorkerReply): void;
  /** Run `fn` as a later task, after any message already waiting. */
  defer(fn: () => void): void;
  now(): number;
  /** One Location's reference (R-STRENGTH-SET-01: a board is scored only against boards of its own set). */
  loadReference(setId: StrengthSetId): Promise<StrengthReference>;
  /** The Mid Game set (`ref: 'rounds'` jobs). Without it such a job fails, and its caller scores it on the main thread. */
  loadRoundSets?(setId: StrengthSetId): Promise<StrengthReference>;
  chunkMs?: number;
}

type Job =
  | { kind: 'odds'; id: number; probe: OddsProbe }
  | { kind: 'strength'; id: number; req: Extract<SimWorkerRequest, { t: 'strength' }>; probe: StrengthProbe | null; posted: number };

export interface SimWorkerHandler {
  onMessage(msg: SimWorkerRequest): void;
  /** Jobs waiting or in progress (tests). */
  pending(): number;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * A CARRIED v2 job (the final board scored against a later reference round, queued at run end) only feeds the boards
 * upload, which waits for it on its own path (`STRENGTH_LATE_UPLOAD_WAIT_MS`). The run-end record (Career row, rank,
 * XP, Match details) waits for the OTHER jobs: your boards' own rounds and every seat's Mid Game and Final Board round
 * scores. So a carried job runs only when nothing else is waiting (R-PERF-RUN-END-RECORD-01): queued first at run
 * end, up to 8 x 160 fights of them used to hold the seats' final boards, and with them the record, for seconds.
 */
export function isCarriedV2(req: { atRound?: number; ref?: 'rounds' }): boolean {
  return req.ref !== 'rounds' && req.atRound !== undefined;
}

export function createSimWorkerHandler(deps: SimWorkerHandlerDeps): SimWorkerHandler {
  const jobs: Job[] = [];
  const chunkMs = deps.chunkMs ?? SIM_WORKER_CHUNK_MS;
  /** One reference file: loaded once, on first need. Each Location has two: its reference and its round sets. */
  interface RefSlot { ref: StrengthReference | null; failed: string | null; loading: boolean; load: (() => Promise<StrengthReference>) | undefined }
  const slots = new Map<string, RefSlot>();
  const slotFor = (set: StrengthSetId, rounds: boolean): RefSlot => {
    const key = `${set}|${rounds ? 'rounds' : 'v2'}`;
    let slot = slots.get(key);
    if (!slot) {
      slot = rounds
        ? { ref: null, failed: deps.loadRoundSets ? null : 'no mid game reference in this worker', loading: false, load: deps.loadRoundSets && ((): Promise<StrengthReference> => deps.loadRoundSets!(set)) }
        : { ref: null, failed: null, loading: false, load: () => deps.loadReference(set) };
      slots.set(key, slot);
    }
    return slot;
  };
  let scheduled = false;

  type StrengthJob = Extract<Job, { kind: 'strength' }>;
  const slotOf = (job: StrengthJob): RefSlot => slotFor(strengthSetOf(job.req.board.setId), job.req.ref === 'rounds');
  const loadRef = (slot: RefSlot): void => {
    if (slot.ref || slot.failed !== null || slot.loading || !slot.load) return;
    slot.loading = true;
    slot.load().then((r) => { slot.ref = r; }, (e) => { slot.failed = messageOf(e); }).finally(() => { slot.loading = false; schedule(); });
  };
  const drop = (job: Job): void => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); };

  /** The job to work on now: the first odds probe, else the first board whose reference is in. A board whose
   *  reference is still loading waits (and never holds up a board of the other reference); one whose reference
   *  failed is answered with an error. */
  const next = (): Job | null => {
    const odds = jobs.find((j) => j.kind === 'odds');
    if (odds) return odds;
    let ready: Job | null = null;
    let later: Job | null = null;
    for (const j of jobs.filter((x): x is StrengthJob => x.kind === 'strength')) {
      const slot = slotOf(j);
      if (slot.failed !== null) { drop(j); deps.post({ t: 'error', id: j.id, message: `strength reference: ${slot.failed}` }); }
      else if (slot.ref) { if (isCarriedV2(j.req)) later ??= j; else ready ??= j; }
      else loadRef(slot);
    }
    return ready ?? later;
  };

  const pump = (): void => {
    scheduled = false;
    const job = next();
    if (!job) return;
    try {
      const start = deps.now();
      if (job.kind === 'odds') {
        let done = job.probe.done();
        while (!done) { done = job.probe.step(1); if (deps.now() - start >= chunkMs) break; }
        if (done) { drop(job); deps.post({ t: 'odds', id: job.id, odds: job.probe.result() }); }
      } else {
        const probe = (job.probe ??= createStrengthProbe(job.req.board, slotOf(job).ref!, job.req.atRound));
        let done = probe.done();
        while (!done) { done = probe.step(1); if (deps.now() - start >= chunkMs) break; }
        if (done) { drop(job); deps.post({ t: 'strength', id: job.id, score: probe.result(), total: probe.total() }); }
        else if (deps.now() - job.posted >= SIM_WORKER_PROGRESS_MS) { job.posted = deps.now(); deps.post({ t: 'progress', id: job.id, done: probe.progress(), total: probe.total() }); }
      }
    } catch (e) {
      drop(job);
      deps.post({ t: 'error', id: job.id, message: messageOf(e) });
    }
    schedule();
  };

  function schedule(): void {
    if (scheduled || jobs.length === 0) return;
    scheduled = true;
    deps.defer(pump);
  }

  return {
    onMessage(msg) {
      switch (msg.t) {
        case 'hello': deps.post({ t: 'ready' }); return;
        case 'warm': loadRef(slotFor(strengthSetOf(msg.setId), false)); return;
        case 'cancel': { const job = jobs.find((j) => j.id === msg.id); if (job) drop(job); return; }
        case 'odds':
          try { jobs.push({ kind: 'odds', id: msg.id, probe: createOddsProbe(msg.input, msg.seed, msg.wave, msg.sims, msg.cap) }); }
          catch (e) { deps.post({ t: 'error', id: msg.id, message: messageOf(e) }); }
          schedule();
          return;
        case 'strength':
          jobs.push({ kind: 'strength', id: msg.id, req: msg, probe: null, posted: deps.now() });
          schedule();
          return;
      }
    },
    pending: () => jobs.length,
  };
}
