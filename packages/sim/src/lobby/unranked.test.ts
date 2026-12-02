import { afterEach, describe, expect, it } from 'vitest';
import type { BoardSnapshot } from '../snapshot';
import { snapshotBoard } from '../snapshot';
import { OPPONENT_POOL, registerOpponentRuns } from '../opponents';
import { HERO_INDEX, playableHeroes } from '../heroes';
import { maxTierFor } from '../config';
import { telemetrySourceOf } from '../runTelemetry';
import { createLobbyRun, createLobbyTable, createRunLobby, lobbyIsUnranked, lobbyIsUnrated, lobbyPoolTelemetryOf, resetLobbyDrivers } from './runLobby';
import { playerRunsFrom } from './snapshotSeats';
import { currentTrial, lobbyQueueOf, preferBy, RANKED_POOL_ID, seatableByQueue, seatQueuePriority, trialById, trialPoolId, UNRANKED_TRIALS } from './unranked';

/**
 * UNRANKED (owner 2026-12-02): R-UNRANKED-01 (the trial game, never rated), R-UNRANKED-02 (Unranked runs seated first,
 * Ranked as the fallback), R-UNRANKED-03 (every seat gets the trial rift's Armor), R-UNRANKED-04 (the queue is recorded).
 */
const HEROES = playableHeroes().map((h) => h.id);
const recorded = (author: string, heroId: string, seed: number, queue?: 'unranked', trialId?: string): BoardSnapshot[] =>
  Array.from({ length: 8 }, (_, i) => ({
    v: 1, wave: i + 1, heroId, resolve: 30, tier: Math.min(6, 1 + Math.floor((i + 1) / 3)), triples: 0, tribes: [], threat: 'glass',
    power: (i + 1) * 10, seed, origin: 'self', author, setId: 'set2', ownerId: `u-${author}`,
    ...(queue ? { queue } : {}), ...(trialId ? { trialId } : {}),
    minions: [{ cardId: 'pack', attack: i + 1, health: i + 1, keywords: [], golden: false }],
  } as unknown as BoardSnapshot));

afterEach(() => { OPPONENT_POOL.length = 0; });

describe('the first trial (owner 2026-12-02: The Outskirts with the Tier 7 rift)', () => {
  it('is on, plays set2 under Summit, and resolves by id', () => {
    const t = currentTrial();
    expect(t).not.toBeNull();
    expect(t!.setId).toBe('set2');
    expect(t!.rift).toBe('summit');
    expect(maxTierFor(t!.rift)).toBe(7);
    expect(trialById(t!.id)).toBe(t);
    expect(trialById('nope')).toBeNull();
    expect(new Set(UNRANKED_TRIALS.map((x) => x.id)).size).toBe(UNRANKED_TRIALS.length);
  });

  it('player text has no em dash, no double hyphen, and never the retired words', () => {
    for (const t of UNRANKED_TRIALS) {
      const text = [t.name, t.blurb, ...t.rules.flatMap((r) => [r.lead, r.title, r.text])].join(' ');
      expect(text).not.toMatch(/—|--|\boath\b|\bclimb\b/i);
    }
  });
});

describe('an Unranked game (R-UNRANKED-01, -03)', () => {
  const trial = currentTrial()!;
  it('pins the queue, the trial, its set and its rift, and is unrated by choice', () => {
    const run = createLobbyRun(42, HEROES[0]!, {}, 'lobby', undefined, undefined, undefined, { trialId: trial.id });
    resetLobbyDrivers(run.lobby!.seats);
    expect(run.queue).toBe('unranked');
    expect(run.trialId).toBe(trial.id);
    expect(run.setId).toBe('set2');
    expect(run.rift).toBe('summit');
    expect(run.runId).toBeUndefined();
    expect(run.lobby!.unrated).toBe('unranked');
    expect(lobbyIsUnranked(run.lobby)).toBe(true);
    expect(lobbyIsUnrated(run.lobby!)).toBe(true);
    expect(lobbyQueueOf(run)).toBe('unranked');
    expect(telemetrySourceOf(run)).toBe('unranked');
    expect(lobbyPoolTelemetryOf(run.lobby!).queue).toBe('unranked');
  });

  it('every seat that plays a hero starts with the rift Armor too, so both sides stay equal', () => {
    const run = createLobbyRun(7, HEROES[1]!, {}, 'lobby', undefined, undefined, undefined, { trialId: trial.id });
    resetLobbyDrivers(run.lobby!.seats);
    for (const seat of run.lobby!.seats) {
      expect(seat.armor, seat.id).toBe((HERO_INDEX[seat.heroId]?.armor ?? 0) + 10);
    }
  });

  it('a Ranked game is unchanged: no queue stamp, rated as before, no rift', () => {
    const run = createLobbyRun(42, HEROES[0]!, {}, 'lobby');
    resetLobbyDrivers(run.lobby!.seats);
    expect(run.queue).toBeUndefined();
    expect(run.rift ?? null).toBeNull();
    expect(lobbyIsUnranked(run.lobby)).toBe(false);
    expect(lobbyQueueOf(run)).toBe('ranked');
    expect(telemetrySourceOf(run)).toBe('ladder');
    for (const seat of run.lobby!.seats) expect(seat.armor, seat.id).toBe(HERO_INDEX[seat.heroId]?.armor ?? 15);
  });

  it('its boards carry the queue and the trial; a Ranked board carries neither', () => {
    const un = createLobbyRun(3, HEROES[0]!, {}, 'lobby', undefined, undefined, undefined, { trialId: trial.id });
    resetLobbyDrivers(un.lobby!.seats);
    const b = snapshotBoard(un);
    expect(b.queue).toBe('unranked');
    expect(b.trialId).toBe(trial.id);
    const ranked = createLobbyRun(3, HEROES[0]!, {}, 'lobby');
    resetLobbyDrivers(ranked.lobby!.seats);
    const r = snapshotBoard(ranked);
    expect('queue' in r).toBe(false);
    expect('trialId' in r).toBe(false);
  });

  it('a practice run is never a lobby queue', () => {
    expect(lobbyQueueOf({ mode: 'practice' })).toBeNull();
  });
});

describe('a trial table seats its own trial first, then Ranked runs; a Ranked table never seats an Unranked run (R-UNRANKED-02, R-UNRANKED-05)', () => {
  it('priority: a trial table takes its own trial, then Ranked, never another trial; a Ranked table never takes Unranked', () => {
    expect(seatQueuePriority({ queue: 'unranked', trialId: 'a' }, 'a')).toBe(0);
    expect(seatQueuePriority({}, 'a')).toBe(1);
    expect(seatQueuePriority({ queue: 'ranked' }, 'a')).toBe(1);
    expect(seatQueuePriority({ queue: 'unranked', trialId: 'b' }, 'a')).toBeNull();
    expect(seatQueuePriority({ queue: 'unranked' }, 'a')).toBeNull();
    expect(seatQueuePriority({}, null)).toBe(0);
    expect(seatQueuePriority({ queue: 'ranked' })).toBe(0);
    expect(seatQueuePriority({ queue: 'unranked', trialId: 'a' }, null)).toBeNull();
    expect(seatQueuePriority({ queue: 'unranked' })).toBeNull();
  });

  it('the lanes are named as the server names them', () => {
    expect(RANKED_POOL_ID).toBe('main');
    expect(trialPoolId('outskirts-summit')).toBe('unranked:outskirts-summit');
  });

  it('the partition is stable: the order inside each group is kept, and a Ranked-only list passes through as it was', () => {
    expect(preferBy([5, 2, 8, 1, 4, 7], (x) => (x % 2 === 0 ? 0 : 1))).toEqual([2, 8, 4, 5, 1, 7]);
    const ranked = [{ k: 3 }, { k: 1 }, { k: 2, queue: 'ranked' as const }];
    expect(seatableByQueue(ranked, null)).toEqual(ranked);
    const mixed = [{ k: 1 }, { k: 2, queue: 'unranked' as const, trialId: 'a' }, { k: 3, queue: 'unranked' as const, trialId: 'b' }, { k: 4 }, { k: 5, queue: 'unranked' as const, trialId: 'a' }];
    expect(seatableByQueue(mixed, null).map((x) => x.k)).toEqual([1, 4]);
    expect(seatableByQueue(mixed, 'a').map((x) => x.k)).toEqual([2, 5, 1, 4]);
  });

  it('a pool run recorded in Unranked knows it', () => {
    registerOpponentRuns([recorded('Un', HEROES[0]!, 1, 'unranked', 'outskirts-summit'), recorded('Rk', HEROES[1]!, 2)]);
    const by = new Map(playerRunsFrom(undefined, undefined, 'set2').map((r) => [r.author, r]));
    expect(by.get('Un')!.queue).toBe('unranked');
    expect(by.get('Un')!.trialId).toBe('outskirts-summit');
    expect(by.get('Rk')!.queue).toBeUndefined();
  });

  /** Three runs of this trial, two of another trial, one Unranked run with no trial, nine Ranked runs; all different
   *  players and heroes. */
  const mixedPool = (trialId: string): void => void registerOpponentRuns([
    recorded('U0', HEROES[0]!, 100, 'unranked', trialId),
    recorded('U1', HEROES[1]!, 101, 'unranked', trialId),
    recorded('U2', HEROES[2]!, 102, 'unranked', trialId),
    recorded('X0', HEROES[3]!, 103, 'unranked', 'another-trial'),
    recorded('X1', HEROES[4]!, 104, 'unranked', 'another-trial'),
    recorded('N0', HEROES[5]!, 105, 'unranked'),
    ...Array.from({ length: 9 }, (_, i) => recorded(`R${i}`, HEROES[6 + i]!, 200 + i)),
  ]);
  const UNRANKED_AUTHORS = new Set(['U0', 'U1', 'U2', 'X0', 'X1', 'N0']);
  const tableOf = (lobby: ReturnType<typeof createRunLobby>): string[] => {
    resetLobbyDrivers(lobby.seats);
    return lobby.seats.filter((s) => s.kind === 'snapshot').map((s) => s.label);
  };

  it('a Ranked table never seats an Unranked run (200 seeds, with and without a band), and a Ranked-only pool seats as before', () => {
    const trialId = currentTrial()!.id;
    mixedPool(trialId);
    const me = HEROES[HEROES.length - 1]!;
    for (let seed = 1; seed <= 200; seed++) {
      const authors = tableOf(createRunLobby(seed, me, {}, 'set2'));
      expect(authors.length, `seed ${seed}`).toBe(7);
      for (const a of authors) expect(UNRANKED_AUTHORS.has(a), `seed ${seed} seated ${a}`).toBe(false);
      // The opponents-first table (the ranked Play) is the same selection.
      for (const a of tableOf(createLobbyTable(seed, {}, 'set2'))) expect(UNRANKED_AUTHORS.has(a), `table seed ${seed}`).toBe(false);
    }
  });

  it('a trial table seats every run of its own trial, fills the rest from Ranked, never another trial, deterministically', () => {
    const trialId = currentTrial()!.id;
    mixedPool(trialId);
    const me = HEROES[HEROES.length - 1]!;
    for (let seed = 1; seed <= 60; seed++) {
      const authors = tableOf(createRunLobby(seed, me, {}, 'set2', { preferUnranked: { trialId } }));
      expect(authors.length, `seed ${seed}`).toBe(7);
      for (const u of ['U0', 'U1', 'U2']) expect(authors, `seed ${seed}`).toContain(u);
      for (const x of ['X0', 'X1', 'N0']) expect(authors, `seed ${seed}`).not.toContain(x);
      expect(authors.filter((a) => a.startsWith('R')).length, `seed ${seed}`).toBe(4);
      // Same seed, same table.
      expect(tableOf(createRunLobby(seed, me, {}, 'set2', { preferUnranked: { trialId } })), `seed ${seed} again`).toEqual(authors);
    }
  });

  it('a trial with too few runs of its own (and Ranked runs too few as well) fills with generated seats, never another trial', () => {
    const trialId = currentTrial()!.id;
    registerOpponentRuns([
      recorded('U0', HEROES[0]!, 100, 'unranked', trialId),
      recorded('X0', HEROES[1]!, 101, 'unranked', 'another-trial'),
      recorded('R0', HEROES[2]!, 200), recorded('R1', HEROES[3]!, 201),
    ]);
    const me = HEROES[HEROES.length - 1]!;
    for (let seed = 1; seed <= 20; seed++) {
      const lobby = createRunLobby(seed, me, {}, 'set2', { preferUnranked: { trialId } });
      const authors = tableOf(lobby);
      expect(authors.sort(), `seed ${seed}`).toEqual(['R0', 'R1', 'U0']);
      expect(lobby.seats.length).toBe(8);
    }
  });

  it('with no Unranked runs at all, a trial table is exactly the Ranked selection', () => {
    registerOpponentRuns(Array.from({ length: 12 }, (_, i) => recorded(`R${i}`, HEROES[i]!, 300 + i)));
    const me = HEROES[HEROES.length - 1]!;
    for (let seed = 1; seed <= 8; seed++) {
      const plain = createRunLobby(seed, me, {}, 'set2');
      resetLobbyDrivers(plain.seats);
      const pref = createRunLobby(seed, me, {}, 'set2', { preferUnranked: { trialId: 'x' } });
      resetLobbyDrivers(pref.seats);
      expect(pref.seats.map((s) => s.runKey ?? s.heroId)).toEqual(plain.seats.map((s) => s.runKey ?? s.heroId));
    }
  });
});
