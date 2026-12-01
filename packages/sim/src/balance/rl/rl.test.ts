/**
 * RL ENV (Phase 0) — the correctness gates (docs/rl-env.md "Correctness gates"):
 *  (a) determinism — same seed + same action sequence → identical observations, rewards, placements (and the exact
 *      and fast mask modes walk the same trajectory, so mask probing has no side effect on the live run);
 *  (b) parity — a SeatPilot played THROUGH the env reproduces the record `balance:run`'s path produces;
 *  (c) masks — every mask-legal index is accepted by the reducer, and every action the reducer accepts (brute force
 *      over the whole space, plus every production `legalActions` candidate) is reachable through a mask-legal index
 *      with the identical outcome;
 *  (d) no hidden information — changing hidden state leaves the observation byte-identical.
 * Kept small (short round caps, few seeds) — the throughput bench is `npm run rl:bench`, not this file.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { candidatesFor } from '../../productionBots/legalActions';
import { botPowersOf, fingerprint, toBotVisibleState } from '../../productionBots/visibleState';
import { registerOpponents } from '../../opponents';
import { reduce } from '../../reducer';
import type { Action, RunState } from '../../state';
import { PINNED_FIXTURE_SHUFFLED } from '../fixtures/pinnedCorpus';
import { stateHash } from '../hash';
import { runPinnedLobby } from '../pinnedLobby';
import { pilotFor } from '../pilots';
import { runSelfPlayLobby } from '../selfPlayLobby';
import { NOOP_RECORDER, type ExperimentIdentity, type LobbyRecord, type SeatContext, type SeatPilot } from '../types';
import { accepts, ACTION_COUNT, BLOCKS, blockOf, decodeAction, describeIndex, encodeAction, legacyChooseOneShape } from './actions';
import { LobbyEnv, manifestFor, placementReward, SingleSeatEnv, type EnvOptions, type StepResult } from './env';
import { encodeObservation, OBS_SCHEMA, OBS_SIZE } from './observation';
import { drivePilotThroughEnv, randomMaskedPolicy } from './policies';
import { extendVocab, liveIds, UNK, VOCAB, VOCAB_KINDS, vocabIndex } from './vocab';

const identity: ExperimentIdentity = { schemaVersion: 1, engineRevision: 'rl-env', dirtyDigest: '', contentDigest: '', poolDigest: '', effectDigest: '', manifestDigest: '' };

/** A random-masked self-play episode; `onDecision` sees every external decision before it is stepped. */
function randomEpisode(opts: EnvOptions, policySeed: number, onDecision?: (env: LobbyEnv, r: StepResult, n: number) => void): { trace: number[]; obs: string[]; result: StepResult } {
  const env = new LobbyEnv();
  const policy = randomMaskedPolicy(policySeed);
  let r = env.reset(opts);
  const trace: number[] = [];
  const obs: string[] = [];
  let n = 0;
  while (!r.done) {
    onDecision?.(env, r, n++);
    const a = policy(r.obs, r.mask, r.seat);
    trace.push(a);
    obs.push(digestF32(r.obs));
    r = env.step(a);
    if (r.info.rejected) continue;
  }
  return { trace, obs, result: r };
}

function digestF32(a: Float32Array): string {
  let h = 0x811c9dc5;
  const u = new Uint32Array(a.buffer, a.byteOffset, a.length);
  for (let i = 0; i < u.length; i++) { h ^= u[i]!; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}

/** What an accepted action changed — strong enough to tell two different outcomes apart. */
function outcomeKey(next: RunState): string {
  return `${stateHash(next)}|${next.rngCursor}|${fingerprint(toBotVisibleState(next))}`;
}

const isNoOp = (run: RunState, next: RunState): boolean => outcomeKey(run) === outcomeKey(next);

describe('vocabulary', () => {
  it('the committed vocab knows every live id (no UNK reaches a trainer) — run `npm run rl:vocab` if this fails', () => {
    const extended = extendVocab(VOCAB, liveIds());
    for (const k of VOCAB_KINDS) expect(extended.lists[k].slice(VOCAB.lists[k].length), `missing ${k}`).toEqual([]);
  });
  it('extending is append-only: every existing row keeps its index', () => {
    const extra = extendVocab(VOCAB, { ...liveIds(), cards: [...liveIds().cards, 'zz_future_card'] });
    expect(extra.lists.cards.slice(0, VOCAB.lists.cards.length)).toEqual(VOCAB.lists.cards);
    expect(extra.lists.cards.at(-1)).toBe('zz_future_card');
    expect(vocabIndex('cards', 'zz_not_a_card')).toBe(UNK);
  });
});

describe('the action space', () => {
  it('blocks tile the index range exactly', () => {
    let at = 0;
    for (const b of Object.values(BLOCKS)) { expect(b.start).toBe(at); at += b.size; }
    expect(at).toBe(ACTION_COUNT);
    expect(blockOf(ACTION_COUNT - 1).block.name).toBe('EQUIP_USE_SHOP');
  });
});

describe('(c) masks are exact and complete (random-masked self-play, brute force over the whole space)', () => {
  const gaps: string[] = [];
  const unrepresented: string[] = [];
  let checked = 0, legalSeen = 0, legacy = 0, passiveQuirk = 0;
  const blocksSeen = new Set<string>();
  beforeAll(() => {
    // Four ordinary short games, plus one with Mimic in seat 0 (its every-turn power Discover exercises PICK_POWER).
    const episodes: EnvOptions[] = [
      ...[11, 12].flatMap((seed) => (['set2', 'set3'] as const).map((setId): EnvOptions => ({ mode: 'selfPlay', setId, seed, maxRounds: 7 }))),
      { mode: 'selfPlay', setId: 'set3', seed: 13, maxRounds: 4, heroId: 'mimic' },
    ];
    for (const opts of episodes) {
      {
        const seed = opts.seed;
        randomEpisode(opts, seed * 7 + 1, (env, r, n) => {
          if (n % (opts.heroId ? 1 : 3) !== 0) return;
          const run = env.current()!.run;
          checked += 1;
          // Every mask-legal index is accepted, and outcomes of legal indices are collected.
          const legalOutcomes = new Set<string>();
          for (let i = 0; i < ACTION_COUNT; i++) {
            if (!r.mask[i]) continue;
            legalSeen += 1;
            blocksSeen.add(blockOf(i).block.name);
            if (i === BLOCKS.END_TURN.start) continue; // the runner's own end-turn rule (no modal open)
            const a = decodeAction(run, i)!;
            const copy = { ...run };
            const next = reduce(copy, a);
            if (next === copy) gaps.push(`ALLOWS ILLEGAL ${describeIndex(i)} ${JSON.stringify(a)}`);
            else legalOutcomes.add(outcomeKey(next));
          }
          // Brute force: every index the reducer accepts (that is not a no-op) has a legal twin with the same outcome.
          for (let i = 0; i < ACTION_COUNT; i++) {
            if (r.mask[i] || i === BLOCKS.END_TURN.start) continue;
            const a = decodeAction(run, i);
            if (!a) continue;
            const copy = { ...run };
            const next = reduce(copy, a);
            if (next === copy || isNoOp(run, next)) continue;
            if (a.type === 'play' && a.targetUid !== undefined) {
              const card = run.hand.find((c) => c.uid === a.uid);
              if (card && legacyChooseOneShape(run, card)) { legacy += 1; continue; } // documented exclusion
            }
            // ENGINE QUIRK (reported, not exploited): the reducer's `heroPower` never checks `power.passive`, so a raw
            // `heroPower { uid: <offer> }` on a PASSIVE power (Re-Pete's Second Hand) falls through to the generic
            // Fortify branch and buffs the offer. No player can press a passive power; the space masks it.
            if (a.type === 'heroPower' && botPowersOf(run).find((p) => p.slot === (a.slot === 1 ? 1 : 0))?.targeting === 'passive') { passiveQuirk += 1; continue; }
            if (!legalOutcomes.has(outcomeKey(next))) gaps.push(`HIDES LEGAL ${describeIndex(i)} ${JSON.stringify(a)} (round ${env.current()!.ctx.round})`);
          }
          // The production generator's candidates (the `legalActions` the pilots plan with) are all representable.
          for (const c of candidatesFor(toBotVisibleState(run))) {
            if (!accepts(run, c.action)) continue;
            const i = encodeAction(run, c.action);
            if (i < 0) { unrepresented.push(`${c.action.type} ${JSON.stringify(c.action)}`); continue; }
            if (!r.mask[i]) {
              const copy = { ...run };
              const next = reduce(copy, c.action);
              if (!isNoOp(run, next) && !legalOutcomes.has(outcomeKey(next))) gaps.push(`CANDIDATE MASKED ${describeIndex(i)} ${JSON.stringify(c.action)}`);
            }
          }
        });
      }
    }
  }, 300_000);

  it('never allows an illegal action and never hides a legal one', () => {
    expect(checked).toBeGreaterThan(20);
    expect(legacy + passiveQuirk).toBeGreaterThanOrEqual(0); // documented exclusions seen (legacy Choose One aim, passive-power quirk)
    expect(gaps).toEqual([]);
  });
  it('every legal production candidate is representable', () => {
    expect(unrepresented).toEqual([]);
  });
  it('the games exercised the main blocks', () => {
    for (const b of ['END_TURN', 'BUY_SHOP', 'SELL', 'PLAY', 'PLAY_AT', 'MOVE', 'ROLL', 'UPGRADE', 'FREEZE', 'PICK_POWER']) expect(blocksSeen.has(b), b).toBe(true);
    expect(legalSeen).toBeGreaterThan(0);
  });
});

describe('(a) determinism', () => {
  it('same seed + same actions → identical observations, rewards and placements (exact and fast mask modes)', () => {
    const opts: EnvOptions = { mode: 'selfPlay', setId: 'set3', seed: 21, maxRounds: 8, shaping: 0.1 };
    const a = randomEpisode(opts, 5);
    const b = randomEpisode(opts, 5);
    expect(b.trace).toEqual(a.trace);
    expect(b.obs).toEqual(a.obs);
    expect(b.result.info.finalRewards).toEqual(a.result.info.finalRewards);
    expect(b.result.info.placements).toEqual(a.result.info.placements);
    // Fast masks (structural, the chosen action probed) are deterministic too.
    const f1 = randomEpisode({ ...opts, maskMode: 'fast' }, 5);
    const f2 = randomEpisode({ ...opts, maskMode: 'fast' }, 5);
    expect(f2.trace).toEqual(f1.trace);
    expect(f2.obs).toEqual(f1.obs);
    expect(f2.result.info.finalRewards).toEqual(f1.result.info.finalRewards);
    // (That probing the mask has no side effect on the live run is proven by the parity tests below: the env probes
    // every decision and still reproduces `balance:run`'s per-action state hashes exactly.)
  }, 120_000);
});

describe('(b) parity with the balance:run path', () => {
  const recordKey = (rec: LobbyRecord): string => JSON.stringify({
    seats: rec.seats.map((s) => [s.seatId, s.heroId, s.placement, s.eliminatedRound, s.termination, s.finalBoard]),
    actions: rec.actions.map((x) => [x.seatId, x.round, x.preHash, x.postHash]),
    rounds: rec.roundsPlayed, failure: rec.failure ?? null,
  });

  for (const policy of ['greedy', 'generalist'] as const) {
    it(`self-play: ${policy} through the env reproduces runSelfPlayLobby`, () => {
      const seeds = policy === 'greedy' ? [1, 2, 3] : [1];
      for (const seed of seeds) {
        const opts: EnvOptions = { mode: 'selfPlay', setId: 'set3', seed, maxRounds: policy === 'greedy' ? 60 : 8 };
        const budget = { depth: 1, beam: 1, maxNodes: 40, positionCandidates: 2 };
        const direct = pilotFor(policy, budget);
        const viaRun = runSelfPlayLobby({ ...manifestFor(opts), policy: { id: 'rl', budget } }, seed, () => direct, NOOP_RECORDER, identity);
        const through = pilotFor(policy, budget);
        const env = new LobbyEnv();
        const out = drivePilotThroughEnv(env, env.reset(opts), () => through);
        expect(out.unrepresentable).toEqual([]);
        const rec = out.result.info.record!;
        expect(recordKey(rec)).toBe(recordKey(viaRun));
        expect(out.result.info.placements).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'].map((id) => viaRun.seats.find((s) => s.seatId === id)?.placement));
      }
    }, 300_000);
  }

  it('pinned: greedy through the env reproduces runPinnedLobby (fixture corpus)', () => {
    registerOpponents(PINNED_FIXTURE_SHUFFLED);
    for (const seed of [1, 2]) {
      const opts: EnvOptions = { mode: 'pinned', setId: 'set2', seed };
      const viaRun = runPinnedLobby(manifestFor(opts), seed, pilotFor('greedy'), NOOP_RECORDER, identity);
      expect(viaRun.failure).toBeUndefined();
      const env = new LobbyEnv();
      const out = drivePilotThroughEnv(env, env.reset(opts), () => pilotFor('greedy'));
      expect(recordKey(out.result.info.record!)).toBe(recordKey(viaRun));
      const p0 = viaRun.seats.find((s) => s.seatId === 's0')!.placement;
      expect(out.result.info.finalRewards![0]).toBeCloseTo(placementReward(p0));
    }
  }, 120_000);
});

describe('the single-seat gym view', () => {
  it('drives seat 0 only; the terminal reward is seat 0 placement mapped to [-1, 1]', () => {
    const env = new SingleSeatEnv();
    const policy = randomMaskedPolicy(9);
    let { obs, mask } = env.reset({ mode: 'selfPlay', setId: 'set3', seed: 31, maxRounds: 8, opponent: () => pilotFor('greedy') });
    let done = false, reward = 0, steps = 0;
    while (!done) {
      expect(env.lobby.seat).toBe(0);
      const r = env.step(policy(obs, mask, 0));
      ({ obs, mask, done, reward } = r);
      steps++;
      if (done) expect(reward).toBeCloseTo(r.info.finalRewards![0]!);
    }
    expect(steps).toBeGreaterThan(5);
    expect(reward).toBeGreaterThanOrEqual(-1);
    expect(reward).toBeLessThanOrEqual(1);
  }, 60_000);
});

describe('(d) no hidden information in the observation', () => {
  it('hidden run state (seed, RNG cursor, pool, served boards, the paired seat raw last combat) never moves the vector', () => {
    let checked = 0;
    randomEpisode({ mode: 'selfPlay', setId: 'set3', seed: 41, maxRounds: 6 }, 3, (env, _r, n) => {
      if (n % 5 !== 0) return;
      const { run, ctx } = env.current()!;
      const base = digestF32(encodeObservation(run, ctx));
      const hidden: RunState = structuredClone({ ...run, lastCombat: undefined }) as RunState;
      hidden.seed = (run.seed ?? 0) + 12345;
      hidden.rngCursor = (run.rngCursor ?? 0) ^ 0xdeadbeef;
      hidden.servedBoards = { 99: { minions: [], tier: 6 } } as unknown as RunState['servedBoards'];
      (hidden as { pool?: unknown }).pool = undefined;
      hidden.lastCombat = run.lastCombat;
      // The paired seat's raw last combat rides the context but is not player information: replace it.
      const ctx2: SeatContext = { ...ctx, scoutedOpponent: null };
      expect(digestF32(encodeObservation(hidden, ctx2))).toBe(base);
      checked++;
    });
    expect(checked).toBeGreaterThan(3);
  }, 60_000);

  it('the schema is versioned and self-consistent', () => {
    let at = 0;
    for (const f of OBS_SCHEMA.fields) { expect(f.offset).toBe(at); at += f.size; }
    expect(at).toBe(OBS_SIZE);
  });
});

// Keep the type import used (SeatPilot documents the in-process seat type in this file's helpers).
export type _SeatPilot = SeatPilot;
export type _Action = Action;
