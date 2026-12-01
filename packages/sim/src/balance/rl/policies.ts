/**
 * RL ENV (Phase 0) — reference policies over the action space: the seeded RANDOM-MASKED policy (the throughput
 * baseline and the coverage driver), an adapter that seats an index policy in-process as a `SeatPilot`, and the
 * PARITY driver that plays an existing `SeatPilot` (greedy / generalist / strategist) THROUGH the space.
 */
import { makeRng, type Rng } from '@game/core';
import type { Action, RunState } from '../../state';
import type { SeatContext, SeatPilot } from '../types';
import { accepts, ACTION_COUNT, BLOCKS, decodeAction, encodeAction, legalMask, type MaskMode } from './actions';
import { encodeObservation } from './observation';
import type { LobbyEnv, StepResult } from './env';

/** An index policy: picks a legal index from the seat's observation + mask. */
export type IndexPolicy = (obs: Float32Array, mask: Uint8Array, seat: number) => number;

/**
 * Uniform over the legal indices, with END_TURN down-weighted to `endTurnWeight` of one ordinary action's mass ×
 * the number of legal actions — i.e. END_TURN is picked with probability `endTurnShare` whenever anything else is
 * legal. Without that a uniform policy spends a turn shuffling (MOVE / HAND_MOVE alone are up to 132 indices) and
 * rarely ends it; with it a turn is ~1/endTurnShare actions, a sane random baseline. Seeded; never `Math.random`.
 */
export function randomMaskedPolicy(seed: number, endTurnShare = 0.15): IndexPolicy {
  const rng: Rng = makeRng(seed >>> 0);
  const end = BLOCKS.END_TURN.start;
  const legal: number[] = [];
  return (_obs, mask) => {
    legal.length = 0;
    for (let i = 0; i < ACTION_COUNT; i++) if (mask[i] && i !== end) legal.push(i);
    if (legal.length === 0) return end;
    if (mask[end] && rng.next() < endTurnShare) return end;
    return legal[rng.int(legal.length)]!;
  };
}

/** Seat an index policy in-process: it sees exactly what an external policy would (obs + mask) and answers with the
 *  decoded action (`null` for END_TURN). */
export function indexPolicyPilot(id: string, policy: IndexPolicy, seat: number, maskMode: MaskMode = 'exact'): SeatPilot {
  return {
    id,
    decide(run: RunState, ctx: SeatContext): Action | null {
      let mask = legalMask(run, maskMode).mask;
      for (;;) {
        const i = policy(encodeObservation(run, ctx), mask, seat);
        if (i === BLOCKS.END_TURN.start) return null;
        const a = decodeAction(run, i);
        if (a && (maskMode === 'exact' || accepts(run, a))) return a;
        mask = Uint8Array.from(mask); mask[i] = 0; // fast mode: a rejected pick is cleared and re-picked
      }
    },
  };
}

export interface ParityOutcome {
  result: StepResult;
  /** Pilot actions the space could not represent (encode → -1) — each one is a coverage gap. */
  unrepresentable: Action[];
  /** Pilot actions the reducer rejected (skipped, exactly as the runner skips them). */
  rejected: number;
}

/**
 * Drive every EXTERNAL seat of `env` with `pilotFor(seat)` THROUGH the action space: ask the pilot, encode its action
 * to an index, check the mask allows it, `step` the index. A proposal the reducer rejects is skipped (the runner
 * tolerates `maxConsecutiveRejections` = 3 of them, then fails the seat — mirrored here). An action the space cannot
 * represent is recorded and (to keep the episode alive for the report) aborts with an error — the parity test asserts
 * the list is empty.
 */
export function drivePilotThroughEnv(env: LobbyEnv, first: StepResult, pilotFor: (seat: number) => SeatPilot): ParityOutcome {
  const unrepresentable: Action[] = [];
  let rejected = 0;
  let r = first;
  let consecutive = 0;
  while (!r.done) {
    const req = env.current()!;
    const pilot = pilotFor(r.seat);
    const a = pilot.decide(req.run, req.ctx);
    const index = a === null || a.type === 'faceOmen' ? BLOCKS.END_TURN.start : encodeAction(req.run, a);
    if (index < 0) { unrepresentable.push(a!); throw Object.assign(new Error(`unrepresentable action ${JSON.stringify(a)}`), { unrepresentable }); }
    if (index !== BLOCKS.END_TURN.start && !accepts(req.run, a!)) {
      rejected += 1; consecutive += 1;
      if (consecutive >= 3) throw new Error(`pilot ${pilot.id} proposed 3 rejected actions in a row (seat ${r.seat})`);
      continue;
    }
    consecutive = 0;
    if (!r.mask[index]) throw new Error(`mask hides the pilot's legal action ${JSON.stringify(a)} (index ${index}) at seat ${r.seat} round ${req.ctx.round}`);
    r = env.step(index);
  }
  return { result: r, unrepresentable, rejected };
}
